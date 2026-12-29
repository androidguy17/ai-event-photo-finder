#!/usr/bin/env bash
# One-command AWS EC2 deploy script for FrameFind (search-only mode, Mumbai ap-south-1).
# Run inside AWS CloudShell (https://console.aws.amazon.com/cloudshell):
#
#   curl -4 -fsSL https://raw.githubusercontent.com/androidguy17/ai-event-photo-finder/main/deploy_aws.sh -o deploy_aws.sh && bash deploy_aws.sh
#
# Optional overrides:
#   REGION=ap-south-1 INSTANCE_TYPE=t3.medium VOLUME_GB=30 bash deploy_aws.sh

set -euo pipefail

REGION="${REGION:-ap-south-1}"
INSTANCE_TYPE="${INSTANCE_TYPE:-t3.medium}"
VOLUME_GB="${VOLUME_GB:-30}"
KEY_NAME="${KEY_NAME:-framefind-key}"
SG_NAME="${SG_NAME:-framefind-sg}"

if ! command -v aws >/dev/null 2>&1; then
  echo "ERROR: AWS CLI not found. Please run this inside AWS CloudShell."
  exit 1
fi

if ! aws sts get-caller-identity >/dev/null 2>&1; then
  echo "ERROR: Not authenticated to AWS. Please run this inside AWS CloudShell."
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

# Pick matching Ubuntu 24.04 AMI architecture
case "$INSTANCE_TYPE" in
  t4g.*|m6g.*|m7g.*|c6g.*|c7g.*|r6g.*|r7g.*|a1.*)
    ARCH="arm64"
    ;;
  *)
    ARCH="amd64"
    ;;
esac

echo "[1/5] Finding latest Ubuntu 24.04 LTS ($ARCH) image in $REGION..."
AMI_PARAM="/aws/service/canonical/ubuntu/server/24.04/stable/current/${ARCH}/hvm/ebs-gp3/ami-id"
AMI_ID="$(aws ssm get-parameter --region "$REGION" --name "$AMI_PARAM" --query 'Parameter.Value' --output text)"
if [ -z "$AMI_ID" ] || [ "$AMI_ID" = "None" ]; then
  echo "ERROR: Could not resolve Ubuntu 24.04 AMI in $REGION."
  exit 1
fi
echo "  AMI: $AMI_ID"

echo "[2/5] Checking default VPC, subnet & firewall (ports 22 & 7860)..."
VPC_ID="$(aws ec2 describe-vpcs --region "$REGION" --filters "Name=isDefault,Values=true" --query 'Vpcs[0].VpcId' --output text)"
if [ -z "$VPC_ID" ] || [ "$VPC_ID" = "None" ]; then
  echo "  No default VPC found in $REGION — creating one..."
  VPC_ID="$(aws ec2 create-default-vpc --region "$REGION" --query 'Vpc.VpcId' --output text)"
fi

SUBNET_ID="$(aws ec2 describe-subnets --region "$REGION" --filters "Name=vpc-id,Values=${VPC_ID}" "Name=default-for-az,Values=true" --query 'Subnets[0].SubnetId' --output text)"
if [ -z "$SUBNET_ID" ] || [ "$SUBNET_ID" = "None" ]; then
  SUBNET_ID="$(aws ec2 describe-subnets --region "$REGION" --filters "Name=vpc-id,Values=${VPC_ID}" --query 'Subnets[0].SubnetId' --output text)"
fi

SG_ID="$(aws ec2 describe-security-groups --region "$REGION" --filters "Name=vpc-id,Values=${VPC_ID}" "Name=group-name,Values=${SG_NAME}" --query 'SecurityGroups[0].GroupId' --output text)"
if [ -z "$SG_ID" ] || [ "$SG_ID" = "None" ]; then
  SG_ID="$(aws ec2 create-security-group --region "$REGION" --group-name "$SG_NAME" --description "FrameFind web & SSH access" --vpc-id "$VPC_ID" --query 'GroupId' --output text)"
fi

for PORT in 22 7860; do
  aws ec2 authorize-security-group-ingress \
    --region "$REGION" \
    --group-id "$SG_ID" \
    --protocol tcp \
    --port "$PORT" \
    --cidr 0.0.0.0/0 >/dev/null 2>&1 || true
done

echo "[3/5] Preparing SSH key pair & startup script..."
mkdir -p "$HOME/.ssh"
chmod 700 "$HOME/.ssh"
KEY_FILE="$HOME/.ssh/${KEY_NAME}.pem"
EXISTING_KEY="$(aws ec2 describe-key-pairs --region "$REGION" --filters "Name=key-name,Values=${KEY_NAME}" --query 'KeyPairs[0].KeyName' --output text)"
if [ -z "$EXISTING_KEY" ] || [ "$EXISTING_KEY" = "None" ]; then
  aws ec2 create-key-pair \
    --region "$REGION" \
    --key-name "$KEY_NAME" \
    --key-type rsa \
    --query 'KeyMaterial' \
    --output text > "$KEY_FILE"
  chmod 600 "$KEY_FILE"
elif [ ! -f "$KEY_FILE" ]; then
  echo "  Note: Key pair '$KEY_NAME' already exists in AWS without a local .pem in CloudShell."
  echo "        The web app will still boot automatically; use EC2 Instance Connect in the console if you need SSH."
fi

UD="$(mktemp /tmp/framefind-aws-ud.XXXXXX.sh)"
trap 'rm -f "$UD"' EXIT
cat > "$UD" <<'USERDATA'
#!/usr/bin/env bash
set -euo pipefail
exec > >(tee -a /var/log/framefind-setup.log) 2>&1
export DEBIAN_FRONTEND=noninteractive

# Add 2 GB swap so Docker build + buffalo_l preload never hit OOM
if [ ! -f /swapfile ]; then
  fallocate -l 2G /swapfile || dd if=/dev/zero of=/swapfile bs=1M count=2048
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

apt-get update
apt-get install -y git curl ca-certificates openssl
curl -fsSL https://get.docker.com | sh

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

echo "[4/5] Launching EC2 instance (${INSTANCE_TYPE}, ${VOLUME_GB} GB gp3) in $REGION..."
INST_ID="$(aws ec2 run-instances \
  --region "$REGION" \
  --image-id "$AMI_ID" \
  --instance-type "$INSTANCE_TYPE" \
  --key-name "$KEY_NAME" \
  --security-group-ids "$SG_ID" \
  --subnet-id "$SUBNET_ID" \
  --associate-public-ip-address \
  --block-device-mappings "[{\"DeviceName\":\"/dev/sda1\",\"Ebs\":{\"VolumeSize\":${VOLUME_GB},\"VolumeType\":\"gp3\",\"DeleteOnTermination\":true}}]" \
  --metadata-options "HttpTokens=required,HttpEndpoint=enabled" \
  --tag-specifications 'ResourceType=instance,Tags=[{Key=Name,Value=framefind}]' \
  --user-data "file://${UD}" \
  --query 'Instances[0].InstanceId' \
  --output text)"

echo "  Instance ID: $INST_ID (waiting for running state...)"
aws ec2 wait instance-running --region "$REGION" --instance-ids "$INST_ID"

echo "[5/5] Fetching public IP..."
PUBLIC_IP="$(aws ec2 describe-instances --region "$REGION" --instance-ids "$INST_ID" --query 'Reservations[0].Instances[0].PublicIpAddress' --output text)"

echo ""
echo "========================================"
echo "EC2 is RUNNING! Public IP: $PUBLIC_IP"
echo "Region: $REGION | Type: $INSTANCE_TYPE"
echo "First-boot Docker build takes ~5-8 min."
echo ""
if [ -f "$KEY_FILE" ]; then
  echo "Watch setup progress:"
  echo "  ssh -o StrictHostKeyChecking=accept-new -i $KEY_FILE ubuntu@$PUBLIC_IP 'sudo tail -f /var/log/framefind-setup.log'"
  echo ""
fi
echo "Once it prints FRAMEFIND_READY, open:"
echo "  http://${PUBLIC_IP}:7860/admin"
echo ""
echo "Tip: Stop (not Terminate) the instance in EC2 Console between events"
echo "     to stretch your \$100 credit across all 6 months."
echo "========================================"
