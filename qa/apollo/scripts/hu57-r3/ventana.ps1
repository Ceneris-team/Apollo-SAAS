# QA HU-57 R3: captura con Windows (PrintWindow) solo la ventana del Edge abierto por la prueba.
param([int]$Id,[string]$Salida)
Add-Type -AssemblyName System.Drawing
Add-Type @"
using System;using System.Runtime.InteropServices;
public class V{[StructLayout(LayoutKind.Sequential)]public struct R{public int L,T,Rt,B;}
[DllImport("user32.dll")]public static extern bool SetProcessDPIAware();
[DllImport("user32.dll")]public static extern bool GetWindowRect(IntPtr h,out R r);
[DllImport("user32.dll")]public static extern bool PrintWindow(IntPtr h,IntPtr dc,uint f);}
"@
[void][V]::SetProcessDPIAware()
$h=(Get-Process -Id $Id).MainWindowHandle; if($h -eq 0){throw 'sin ventana'}
$r=New-Object V+R; [void][V]::GetWindowRect($h,[ref]$r)
$b=New-Object Drawing.Bitmap ($r.Rt-$r.L),($r.B-$r.T); $g=[Drawing.Graphics]::FromImage($b); $dc=$g.GetHdc(); $ok=[V]::PrintWindow($h,$dc,2); $g.ReleaseHdc($dc); $b.Save($Salida); "$ok $($b.Width)x$($b.Height)"
