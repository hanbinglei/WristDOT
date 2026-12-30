# 在构建器专用的临时目录生成预览版自签名证书。不会导入系统证书库。
$ErrorActionPreference='Stop'
$rsa=[Security.Cryptography.RSA]::Create(2048)
try {
  $req=[Security.Cryptography.X509Certificates.CertificateRequest]::new(
    'CN=WristDOT Preview',$rsa,[Security.Cryptography.HashAlgorithmName]::SHA256,
    [Security.Cryptography.RSASignaturePadding]::Pkcs1)
  $cert=$req.CreateSelfSigned([DateTimeOffset]::UtcNow.AddDays(-1),[DateTimeOffset]::UtcNow.AddYears(3))
  try {
    if ((Test-Path -LiteralPath private.pem) -or (Test-Path -LiteralPath certificate.pem)){throw '非空目录'}
    Set-Content -LiteralPath private.pem -Value $rsa.ExportRSAPrivateKeyPem() -Encoding ascii -NoNewline
    Set-Content -LiteralPath certificate.pem -Value $cert.ExportCertificatePem() -Encoding ascii -NoNewline
  }finally{$cert.Dispose()}
}finally{$rsa.Dispose()}
