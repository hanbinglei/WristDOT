# 仅供维护者在 Windows / PowerShell 7 本机运行。仓库只放公开指纹。
param([Parameter(Mandatory)][ValidateSet('Init','Build','Backup','Restore')][string]$Action,
      [string]$BackupPath)
$ErrorActionPreference='Stop'
if (!$IsWindows) {throw 'Windows DPAPI required'}
$root=Join-Path $HOME 'AppData\Local\WristDOT\signing'
$vault=Join-Path $root 'org.wristdot.link.dpapi'
$pin=Join-Path $PSScriptRoot 'release-cert.sha256'
$scope=[Security.Cryptography.DataProtectionScope]::CurrentUser
$extra=[Text.Encoding]::UTF8.GetBytes('WristDOT org.wristdot.link release v1')
function Write-NewBytes([string]$Path,[byte[]]$Bytes){
  $out=[IO.File]::Open($Path,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::None)
  try{$out.Write($Bytes,0,$Bytes.Length)}finally{$out.Dispose()}
}
function Save-WristIdentity($Certificate){
  [void][IO.Directory]::CreateDirectory($root)
  $raw=$Certificate.Export([Security.Cryptography.X509Certificates.X509ContentType]::Pfx)
  try{
    $sealed=[Security.Cryptography.ProtectedData]::Protect($raw,$extra,$scope)
    Write-NewBytes $vault $sealed
  }finally{[Array]::Clear($raw,0,$raw.Length)}
}
$flags=[Security.Cryptography.X509Certificates.X509KeyStorageFlags]::EphemeralKeySet -bor [Security.Cryptography.X509Certificates.X509KeyStorageFlags]::Exportable
$cert=$null
$rsa=$null
$key=$null
try{
  if($Action -eq 'Init'){
    if([IO.File]::Exists($vault) -or [IO.File]::Exists($pin)){throw '已有签名或指纹，禁止自动更换。'}
    $rsa=[Security.Cryptography.RSA]::Create(2048)
    $req=[Security.Cryptography.X509Certificates.CertificateRequest]::new('CN=WristDOT Release',$rsa,[Security.Cryptography.HashAlgorithmName]::SHA256,[Security.Cryptography.RSASignaturePadding]::Pkcs1)
    $cert=$req.CreateSelfSigned([DateTimeOffset]::UtcNow.AddDays(-1),[DateTimeOffset]::UtcNow.AddYears(25))
    Save-WristIdentity $cert
    Write-NewBytes $pin ([Text.Encoding]::ASCII.GetBytes($cert.GetCertHashString('SHA256').ToLowerInvariant()+"`n"))
  }elseif($Action -eq 'Restore'){
    if([IO.File]::Exists($vault) -or ![IO.File]::Exists($pin)){throw '只允许在已有公开指纹且无本机密钥时恢复。'}
    $pw=Read-Host '输入备份密码' -AsSecureString
    try{$cert=[Security.Cryptography.X509Certificates.X509Certificate2]::new([IO.File]::ReadAllBytes($BackupPath),$pw,$flags)}finally{$pw.Dispose()}
  }else{
    if(![IO.File]::Exists($vault)){throw '找不到维护者签名，请从备份恢复。'}
    $raw=[Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes($vault),$extra,$scope)
    try{$cert=[Security.Cryptography.X509Certificates.X509Certificate2]::new($raw,[string]::Empty,$flags)}
    finally{[Array]::Clear($raw,0,$raw.Length)}
  }
  $fingerprint=$cert.GetCertHashString('SHA256').ToLowerInvariant()
  if(!$cert.HasPrivateKey -or $fingerprint -cne [IO.File]::ReadAllText($pin).Trim() -or $cert.NotAfter -le [DateTime]::Now){throw '签名与固定证书不符或已到期。'}
  if($Action -eq 'Restore'){Save-WristIdentity $cert}
  if($Action -eq 'Backup'){
    if(![IO.Path]::IsPathFullyQualified($BackupPath) -or [IO.Path]::GetExtension($BackupPath) -ne '.pfx'){throw '请指定离线介质上的 .pfx 绝对路径。'}
    $pw=Read-Host '为备份设置独立长密码（至少 16 位）' -AsSecureString
    try{
      if($pw.Length -lt 16){throw '备份密码过短。'}
      Write-NewBytes $BackupPath ($cert.Export([Security.Cryptography.X509Certificates.X509ContentType]::Pfx,$pw))
    }finally{$pw.Dispose()}
  }
  if($Action -eq 'Build'){
    $dir=[IO.Path]::GetFullPath((Get-Location).Path)
    if([IO.Directory]::GetParent($dir).Parent.Name -notlike 'wristdot-preview-*' -or !$dir.EndsWith('\sign\release')){throw '仅允许构建器签名目录。'}
    $key=[Security.Cryptography.X509Certificates.RSACertificateExtensions]::GetRSAPrivateKey($cert)
    Write-NewBytes (Join-Path $dir 'certificate.pem') ([Text.Encoding]::ASCII.GetBytes($cert.ExportCertificatePem()))
    Write-NewBytes (Join-Path $dir 'private.pem') ([Text.Encoding]::ASCII.GetBytes($key.ExportRSAPrivateKeyPem()))
  }
  Write-Output $fingerprint
}finally{
  if($key){$key.Dispose()}
  if($cert){$cert.Dispose()}
  if($rsa){$rsa.Dispose()}
}
