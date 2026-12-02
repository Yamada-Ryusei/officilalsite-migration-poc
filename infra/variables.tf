variable "aws_region" {
  description = "メインリソース(S3等)を作成するリージョン"
  type        = string
  default     = "ap-northeast-1"
}

variable "project_name" {
  description = "リソース命名のプレフィックス"
  type        = string
  default     = "cloudcentric-poc"
}

variable "allowed_ip" {
  description = "PoCサイトへのアクセスを許可する自社IP(CIDR形式)"
  type        = string
  default     = "153.127.216.82/32"
}

variable "github_org_repo" {
  description = "GitHub Actions用OIDC連携を許可するリポジトリ(org/repo形式)"
  type        = string
  default     = "Yamada-Ryusei/officilalsite-migration-poc"
}
