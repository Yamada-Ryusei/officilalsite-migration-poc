terraform {
  required_version = ">= 1.5.0"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
  }
}

# S3/CloudFront等のメインリソース用（東京リージョン、本番EC2/RDSと同じ想定）
provider "aws" {
  region = var.aws_region

  default_tags {
    tags = {
      Project   = "official-site-migration-poc"
      ManagedBy = "terraform"
      Env       = "poc"
    }
  }
}

# CloudFront用のWAF Web ACLはus-east-1でのみ作成可能というAWSの制約に対応
provider "aws" {
  alias  = "us_east_1"
  region = "us-east-1"

  default_tags {
    tags = {
      Project   = "official-site-migration-poc"
      ManagedBy = "terraform"
      Env       = "poc"
    }
  }
}
