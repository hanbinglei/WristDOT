$ErrorActionPreference='Stop'
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
using System.Text;
public static class BandSpelling {
  [DllImport("icu.dll", CharSet=CharSet.Unicode,ExactSpelling=true)]
  static extern IntPtr utrans_openU(string id,int size,int direction,IntPtr rules,int length,IntPtr err,ref int status);
  [DllImport("icu.dll", CharSet=CharSet.Unicode,ExactSpelling=true)]
  static extern void utrans_transUChars(IntPtr trans,[In,Out] StringBuilder s,ref int size,int capacity,int start,ref int limit,ref int status);
  [DllImport("icu.dll", ExactSpelling=true)]
  static extern void utrans_close(IntPtr trans);
  public static string Convert(string str) {
    int status=0;
    var t=utrans_openU("Han-Latin",-1,0,IntPtr.Zero,0,IntPtr.Zero,ref status);
    if(status>0||t==IntPtr.Zero)throw new Exception("Open ICU "+status);
    try {
      var s=new StringBuilder(str,str.Length*12+256);
      int size=str.Length,end=size;
      utrans_transUChars(t,s,ref size,s.Capacity,0,ref end,ref status);
      if(status>0)throw new Exception("Convert ICU "+status);
      return s.ToString();
    } finally {utrans_close(t);}
  }
}
'@
# 只取 GB2312 一级与二级汉字区，用系统 ICU 分字注音，不读取用户词库。
$gb = [Text.Encoding]::GetEncoding(936)
$map = [ordered]@{}
foreach($row in 176..247){
  $last = if($row -eq 215){249}else{254}
  $chars = @(161..$last | ForEach-Object {$gb.GetString([byte[]]@($row,$_))})
  $spell = [BandSpelling]::Convert(($chars -join '|')).Split('|')
  if($chars.Count -ne $spell.Count){ throw "Transliteration failed at row $row" }
  for($i=0;$i -lt $chars.Count;$i++){
    $py=$spell[$i].Normalize([Text.NormalizationForm]::FormD).Replace("u$([char]0x308)",'v') -replace '[\u0300-\u036f]',''
    if($py -cnotmatch '^[a-z]+$'){throw "No reading for $($chars[$i])"}
    $map[$py]+=$chars[$i]
  }
}
$out = [ordered]@{}
foreach($py in ($map.Keys|Sort-Object)){ $out[$py]=$map[$py] }
$root = Split-Path -Path $PSScriptRoot -Parent
[IO.File]::WriteAllText((Join-Path $root 'client/pinyin.json'), (ConvertTo-Json -InputObject $out) + [Environment]::NewLine, [Text.UTF8Encoding]::new($false))
