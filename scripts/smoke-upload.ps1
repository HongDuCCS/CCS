# CCS 冒烟测试：上传/头像/签名/markdown 文章
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$ErrorActionPreference = "Stop"
$base = "http://127.0.0.1:8787"
$cookie = "$env:TEMP\ccs-cookie.txt"

curl.exe -s -c $cookie -H "Content-Type: application/json" -d '{"username":"admin","password":"admin123"}' "$base/api/auth/login" | Out-Null
"1. login ok"

$up = curl.exe -s -b $cookie -F "file=@$env:TEMP\test-img.png" "$base/api/upload"
"2. upload: $up"
$url = ($up | ConvertFrom-Json).url

$code = curl.exe -s -o NUL -w "%{http_code} %{content_type} %{size_download}" $url
"3. get image: $code"

$code2 = curl.exe -s -o NUL -w "%{http_code}" -F "file=@$env:TEMP\test-img.png" "$base/api/upload"
"4. no-auth upload: HTTP $code2"

$code3 = curl.exe -s -o NUL -w "%{http_code}" -b $cookie -F "file=@$env:TEMP\test-not-img.txt" "$base/api/upload"
"5. non-image: HTTP $code3"

$body = "{`"avatar`":`"$url`",`"signature`":`"Code and poetry`",`"nickname`":`"admin`",`"username`":`"admin`"}"
$p = curl.exe -s -b $cookie -H "Content-Type: application/json" -X PATCH -d $body "$base/api/auth/profile"
"6. save profile: $p"

$me = curl.exe -s -b $cookie "$base/api/auth/me" | ConvertFrom-Json
"7. me: avatar=$($me.user.avatar) sig=$($me.user.signature)"

$md = "# Heading`n`nThis is **bold** and *italic*.`n`n> quote line`n`n- item 1`n- item 2`n`n``````js`nconsole.log('hi')`n``````"
$payload = @{ title = "Markdown Test"; summary = "test"; category = "knowledge"; content = $md } | ConvertTo-Json -Compress
$a = curl.exe -s -b $cookie -H "Content-Type: application/json" -d $payload "$base/api/articles" | ConvertFrom-Json
"8. publish md article: id=$($a.id)"

$d = curl.exe -s "$base/api/articles/$($a.id)" | ConvertFrom-Json
"9. detail: author=$($d.article.author_name) avatar=$($d.article.author_avatar) sig=$($d.article.author_signature)"

$list = curl.exe -s "$base/api/articles" | ConvertFrom-Json
"10. list avatar present: $([bool]$list.items[0].author_avatar)"
