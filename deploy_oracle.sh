#!/usr/bin/env bash
# One-command Oracle Cloud Always Free (Ampere A1 ARM, 2 OCPU / 12 GB RAM) deploy
# script for FrameFind (search-only mode). Run inside Oracle Cloud Shell:
#
#   curl -fsSL https://raw.githubusercontent.com/androidguy17/ai-event-photo-finder/main/deploy_oracle.sh -o deploy.sh && bash deploy.sh
#
# Pass --retry to keep retrying every 60s if Mumbai/Hyderabad is out of host capacity.

set -euo pipefail

RETRY_MODE=false
if [ "${1:-}" = "--retry" ]; then
  RETRY_MODE=true
fi

COMP="${OCI_TENANCY:-${OCI_CLI_TENANCY_ID:-}}"
if [ -z "$COMP" ]; then
  echo "ERROR: Please run this inside Oracle Cloud Shell (OCI_TENANCY not set)."
  exit 1
fi

read -rsp "Choose an ADMIN_PASSWORD for FrameFind: " ADMIN_PW
echo
if [ -z "$ADMIN_PW" ]; then
  echo "ERROR: Password cannot be empty."
  exit 1
fi
PW_B64="$(printf '%s' "$ADMIN_PW" | base64 -w0)"
unset ADMIN_PW

echo "[1/5] Finding Availability Domain & Ubuntu 24.04 ARM image..."
AD="$(oci iam availability-domain list --query 'data[0].name' --raw-output)"
IMAGE_ID="$(oci compute image list \
  --compartment-id "$COMP" \
  --operating-system "Canonical Ubuntu" \
  --shape "VM.Standard.A1.Flex" \
  --all \
  --query "data[?contains(\"display-name\", '24.04') && !contains(\"display-name\", 'Minimal')].id | [0]" \
  --raw-output)"
if [ -z "$IMAGE_ID" ] || [ "$IMAGE_ID" = "null" ]; then
  IMAGE_ID="$(oci compute image list \
    --compartment-id "$COMP" \
    --operating-system "Canonical Ubuntu" \
    --shape "VM.Standard.A1.Flex" \
    --all \
    --query "data[?contains(\"display-name\", '24.04')].id | [0]" \
    --raw-output)"
fi
if [ -z "$IMAGE_ID" ] || [ "$IMAGE_ID" = "null" ]; then
  echo "ERROR: Could not find a Canonical Ubuntu 24.04 image for VM.Standard.A1.Flex."
  exit 1
fi
echo "  AD: $AD"

echo "[2/5] Setting up VCN, firewall (ports 22 & 7860), and public subnet..."
VCN_ID="$(oci network vcn list --compartment-id "$COMP" --display-name framefind-vcn --lifecycle-state AVAILABLE --query 'data[0].id' --raw-output)"
if [ -z "$VCN_ID" ] || [ "$VCN_ID" = "null" ]; then
  VCN_ID="$(oci network vcn create --compartment-id "$COMP" --display-name framefind-vcn --cidr-block 10.0.0.0/16 --query 'data.id' --raw-output)"
fi

IGW_ID="$(oci network internet-gateway list --compartment-id "$COMP" --vcn-id "$VCN_ID" --lifecycle-state AVAILABLE --query 'data[0].id' --raw-output)"
if [ -z "$IGW_ID" ] || [ "$IGW_ID" = "null" ]; then
  IGW_ID="$(oci network internet-gateway create --compartment-id "$COMP" --vcn-id "$VCN_ID" --is-enabled true --display-name framefind-igw --query 'data.id' --raw-output)"
fi

RT_ID="$(oci network vcn get --vcn-id "$VCN_ID" --query 'data."default-route-table-id"' --raw-output)"
oci network route-table update --rt-id "$RT_ID" --force \
  --route-rules "[{\"destination\":\"0.0.0.0/0\",\"networkEntityId\":\"$IGW_ID\"}]" >/dev/null

SL_ID="$(oci network vcn get --vcn-id "$VCN_ID" --query 'data."default-security-list-id"' --raw-output)"
oci network security-list update --security-list-id "$SL_ID" --force \
  --ingress-security-rules '[
    {"protocol":"6","source":"0.0.0.0/0","tcpOptions":{"destinationPortRange":{"min":22,"max":22}},"description":"SSH"},
    {"protocol":"6","source":"0.0.0.0/0","tcpOptions":{"destinationPortRange":{"min":7860,"max":7860}},"description":"FrameFind"}
  ]' >/dev/null

SUBNET_ID="$(oci network subnet list --compartment-id "$COMP" --vcn-id "$VCN_ID" --display-name framefind-subnet --lifecycle-state AVAILABLE --query 'data[0].id' --raw-output)"
if [ -z "$SUBNET_ID" ] || [ "$SUBNET_ID" = "null" ]; then
  SUBNET_ID="$(oci network subnet create --compartment-id "$COMP" --vcn-id "$VCN_ID" --cidr-block 10.0.1.0/24 --display-name framefind-subnet --query 'data.id' --raw-output)"
fi

echo "[3/5] Preparing SSH key & startup script..."
KEY="$HOME/.ssh/framefind_rsa"
[ -f "$KEY" ] || ssh-keygen -t rsa -b 4096 -f "$KEY" -N "" >/dev/null

UD="$(mktemp /tmp/framefind-user-data.XXXXXX.sh)"
trap 'rm -f "$UD"' EXIT
cat > "$UD" <<'USERDATA'
#!/usr/bin/env bash
set -euo pipefail
exec > >(tee -a /var/log/framefind-setup.log) 2>&1
export DEBIAN_FRONTEND=noninteractive

apt-get update
apt-get install -y git curl ca-certificates openssl iptables-persistent
curl -fsSL https://get.docker.com | sh

iptables -I INPUT 6 -m state --state NEW -p tcp --dport 7860 -j ACCEPT || iptables -A INPUT -m state --state NEW -p tcp --dport 7860 -j ACCEPT
netfilter-persistent save

mkdir -p /opt && cd /opt
if [ ! -d ai-event-photo-finder ]; then
  git clone https://github.com/androidguy17/ai-event-photo-finder.git
fi
cd ai-event-photo-finder

ADMIN_PW="$(printf '%s' '__PW_B64__' | base64 -d)"
{
  echo "PORT=7860"
  echo "ADMIN_PASSWORD=$ADMIN_PW"
  echo "SESSION_SECRET=$(openssl rand -hex 32)"
  echo "COOKIE_SECURE=false"
  echo "INSTALL_PLAYWRIGHT=false"
  echo "SEARCH_ONLY_MODE=true"
  echo "INSIGHTFACE_MODEL=buffalo_l"
  echo "FACE_DET_SIZE=640"
  echo "FACE_ENGINE_PRELOAD=true"
} > .env
chmod 600 .env
unset ADMIN_PW

docker compose up -d --build
echo "FRAMEFIND_READY"
USERDATA
sed -i "s|__PW_B64__|${PW_B64}|g" "$UD"
unset PW_B64

OCPUS="${OCPUS:-2}"
MEMORY_GB="${MEMORY_GB:-12}"
SHAPE_CONFIG="{\"ocpus\":${OCPUS},\"memoryInGBs\":${MEMORY_GB}}"

echo "[4/5] Launching Always Free VM (${OCPUS} OCPU, ${MEMORY_GB} GB RAM)..."
ATTEMPT=0
INST_ID=""
while true; do
  ATTEMPT=$((ATTEMPT + 1))
  ERR_FILE="$(mktemp /tmp/framefind-err.XXXXXX)"
  if INST_ID="$(oci compute instance launch \
      --availability-domain "$AD" \
      --compartment-id "$COMP" \
      --shape "VM.Standard.A1.Flex" \
      --shape-config "$SHAPE_CONFIG" \
      --image-id "$IMAGE_ID" \
      --subnet-id "$SUBNET_ID" \
      --assign-public-ip true \
      --display-name "framefind" \
      --ssh-authorized-keys-file "${KEY}.pub" \
      --user-data-file "$UD" \
      --wait-for-state RUNNING \
      --query 'data.id' --raw-output 2>"$ERR_FILE")"; then
    rm -f "$ERR_FILE"
    break
  fi
  if grep -qi "Out of host capacity" "$ERR_FILE"; then
    rm -f "$ERR_FILE"
    if [ "$RETRY_MODE" = "true" ]; then
      echo "  [Attempt $ATTEMPT] Out of host capacity in $AD — retrying in 60s... (Ctrl+C to stop)"
      sleep 60
      continue
    else
      echo ""
      echo "Oracle $AD is temporarily out of free ARM capacity."
      echo "Options:"
      echo "  1) Auto-retry every 60s:            bash deploy.sh --retry"
      echo "  2) Try smaller (1 OCPU / 6 GB RAM): OCPUS=1 MEMORY_GB=6 bash deploy.sh --retry"
      exit 2
    fi
  fi
  if grep -qi "TooManyRequests" "$ERR_FILE"; then
    rm -f "$ERR_FILE"
    if [ "$RETRY_MODE" = "true" ]; then
      echo "  [Attempt $ATTEMPT] Rate limited by Oracle — backing off 120s..."
      sleep 120
      continue
    fi
  fi
  echo "ERROR launching instance:"
  cat "$ERR_FILE"
  rm -f "$ERR_FILE"
  exit 1
done

echo "[5/5] Fetching public IP..."
PUBLIC_IP="$(oci compute instance list-vnics --instance-id "$INST_ID" --query 'data[0]."public-ip"' --raw-output)"
echo ""
echo "========================================"
echo "VM is RUNNING! Public IP: $PUBLIC_IP"
echo "First-boot Docker build takes ~6-10 min."
echo ""
echo "Watch setup progress:"
echo "  ssh -i $KEY ubuntu@$PUBLIC_IP 'sudo tail -f /var/log/framefind-setup.log'"
echo ""
echo "Once it prints FRAMEFIND_READY, open:"
echo "  http://${PUBLIC_IP}:7860/admin"
echo "========================================"
