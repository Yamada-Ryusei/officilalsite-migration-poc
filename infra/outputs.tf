output "s3_bucket_name" {
  value = aws_s3_bucket.site.bucket
}

output "cloudfront_domain_name" {
  description = "PoC確認用URL(自社IPからのみアクセス可能)"
  value       = "https://${aws_cloudfront_distribution.site.domain_name}"
}

output "cloudfront_distribution_id" {
  value = aws_cloudfront_distribution.site.id
}

output "github_actions_role_arn" {
  description = "GitHub ActionsのSecretsに設定するIAM Role ARN"
  value       = aws_iam_role.github_actions_deploy.arn
}
