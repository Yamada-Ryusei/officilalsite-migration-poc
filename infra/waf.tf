# CloudFront用のWAFリソースはus-east-1でのみ作成可能(AWSの仕様)
resource "aws_wafv2_ip_set" "allowed" {
  provider = aws.us_east_1

  name               = "${var.project_name}-allowed-ips"
  scope              = "CLOUDFRONT"
  ip_address_version = "IPV4"
  addresses          = [var.allowed_ip]
}

resource "aws_wafv2_web_acl" "site" {
  provider = aws.us_east_1

  name  = "${var.project_name}-web-acl"
  scope = "CLOUDFRONT"

  # 許可リストにないIPは全てブロックする(デフォルトでブロック、IPSetにマッチしたものだけ許可)
  default_action {
    block {}
  }

  rule {
    name     = "allow-office-ip"
    priority = 0

    action {
      allow {}
    }

    statement {
      ip_set_reference_statement {
        arn = aws_wafv2_ip_set.allowed.arn
      }
    }

    visibility_config {
      cloudwatch_metrics_enabled = true
      metric_name                = "${var.project_name}-allow-office-ip"
      sampled_requests_enabled   = true
    }
  }

  visibility_config {
    cloudwatch_metrics_enabled = true
    metric_name                = "${var.project_name}-web-acl"
    sampled_requests_enabled   = true
  }
}
