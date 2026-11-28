param(
    [string] $InputPdf = (Join-Path $PSScriptRoot '..\data\raw\docs\murra_1983_mita.pdf'),
    [string] $OutputJson = (Join-Path $PSScriptRoot '..\data\raw\docs\murra_1983_mita.pages.json')
)
$ErrorActionPreference = 'Stop'
$inputFile = (Resolve-Path -LiteralPath $InputPdf).Path
$destination = [IO.Path]::GetFullPath($OutputJson)
$poppler = Get-Command pdftoppm -ErrorAction Stop
$pdfinfo = Get-Command pdfinfo -ErrorAction Stop
$info = & $pdfinfo.Source $inputFile
$pageLine = $info | Select-String '^Pages:\s+(\d+)\s*$'
if ($LASTEXITCODE -ne 0 -or -not $pageLine) { throw 'Unable to read the page count.' }
$expectedPages = [int]$pageLine.Matches[0].Groups[1].Value

Add-Type -AssemblyName System.Runtime.WindowsRuntime
[Windows.Storage.StorageFile,Windows.Storage,ContentType=WindowsRuntime] | Out-Null
[Windows.Storage.Streams.IRandomAccessStreamWithContentType,Windows.Storage.Streams,ContentType=WindowsRuntime] | Out-Null
[Windows.Graphics.Imaging.BitmapDecoder,Windows.Graphics.Imaging,ContentType=WindowsRuntime] | Out-Null
[Windows.Graphics.Imaging.SoftwareBitmap,Windows.Graphics.Imaging,ContentType=WindowsRuntime] | Out-Null
[Windows.Globalization.Language,Windows.Globalization,ContentType=WindowsRuntime] | Out-Null
[Windows.Media.Ocr.OcrEngine,Windows.Media.Ocr,ContentType=WindowsRuntime] | Out-Null
[Windows.Media.Ocr.OcrResult,Windows.Media.Ocr,ContentType=WindowsRuntime] | Out-Null

$asTask = [System.WindowsRuntimeSystemExtensions].GetMethods() |
    Where-Object { $_.Name -eq 'AsTask' -and $_.IsGenericMethod -and
        $_.GetGenericArguments().Count -eq 1 -and $_.GetParameters().Count -eq 1 -and
        $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' } |
    Select-Object -First 1

function Wait-OcrOperation([object] $Operation, [type] $ResultType) {
    $task = $asTask.MakeGenericMethod($ResultType).Invoke($null, @($Operation))
    $task.GetAwaiter().GetResult()
}

$language = [Windows.Globalization.Language]::new('es-ES')
$recognizer = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage($language)
if (-not $recognizer) { throw 'Install the Spanish OCR language pack (es-ES) for Windows.' }

$images = New-Item -ItemType Directory -Path (Join-Path ([IO.Path]::GetTempPath()) ('knotzero-ocr-' + [guid]::NewGuid()))
try {
    & $poppler.Source -scale-to 2500 -png $inputFile (Join-Path $images.FullName 'page')
    if ($LASTEXITCODE -ne 0) { throw 'Unable to rasterize the official PDF.' }
    $pages = [ordered] @{}
    foreach ($image in Get-ChildItem -LiteralPath $images.FullName -Filter 'page-*.png' | Sort-Object Name) {
        $page = [string][int]($image.BaseName -replace '^page-', '')
        $file = Wait-OcrOperation ([Windows.Storage.StorageFile]::GetFileFromPathAsync($image.FullName)) ([Windows.Storage.StorageFile])
        $stream = Wait-OcrOperation ($file.OpenReadAsync()) ([Windows.Storage.Streams.IRandomAccessStreamWithContentType])
        try {
            $decoder = Wait-OcrOperation ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
            $bitmap = Wait-OcrOperation ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
            try {
                $recognized = Wait-OcrOperation ($recognizer.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])
                $pages[$page] = ($recognized.Lines | ForEach-Object Text) -join [Environment]::NewLine
            } finally { $bitmap.Dispose() }
        } finally { $stream.Dispose() }
    }
    if ($pages.Count -ne $expectedPages -or @($pages.Values | Where-Object Length -lt 100).Count -gt 0) {
        throw 'Incomplete OCR. The existing transcription was preserved.'
    }
    $tempJson = $destination + '.' + [guid]::NewGuid() + '.tmp'
    [IO.File]::WriteAllText($tempJson, ($pages | ConvertTo-Json -Depth 3), [Text.UTF8Encoding]::new($false))
    Move-Item -LiteralPath $tempJson -Destination $destination -Force
    Write-Output "$($pages.Count) pages saved to $destination"
} finally {
    Get-ChildItem -LiteralPath $images.FullName -Filter 'page-*.png' |
        ForEach-Object { Remove-Item -LiteralPath $_.FullName }
    Remove-Item -LiteralPath $images.FullName
}
