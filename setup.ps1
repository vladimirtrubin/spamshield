#requires -Version 7.2
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
function Invoke-SpamShieldCloud {
    & npx.cmd --yes -p node@22.24.0 -p wrangler@4.176.0 wrangler @args
    if ($LASTEXITCODE -ne 0) { throw 'Cloudflare setup failed.' }
}
function Invoke-SpamShieldTelegram($method,$body) {
    try {
        $result = Invoke-RestMethod -Method Post -Uri "https://api.telegram.org/bot$botKey/$method" -Body ($body | ConvertTo-Json -Compress) -ContentType 'application/json'
        if ($result.ok) { return $result.result }
    } catch {}
    throw "Telegram $method failed. Check the token and connection."
}
Invoke-SpamShieldCloud login
$botKey = Read-Host 'Dedicated BotFather token' -MaskInput
try {
    $botInfo = Invoke-SpamShieldTelegram getMe @{}
    if (!$botInfo.can_connect_to_business) { throw 'Enable Business Mode in BotFather first.' }
    Write-Host "Connecting @$($botInfo.username)"
    $old = Invoke-SpamShieldTelegram getWebhookInfo @{}
    if ($old.url) { throw 'This bot already has a webhook. Use a fresh bot.' }
    Invoke-SpamShieldCloud deploy
    $endpoint = (Read-Host 'Paste the deployed https://spamshield.<your-subdomain>.workers.dev URL').TrimEnd('/')
    if ($endpoint -notmatch '^https://spamshield\.[a-z0-9-]+\.workers\.dev$') { throw 'Unexpected Worker URL.' }
    Invoke-SpamShieldCloud d1 execute spamshield --remote --file=schema.sql --yes
    $hookKey = [Convert]::ToHexString([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
    $botKey | & npx.cmd --yes -p node@22.24.0 -p wrangler@4.176.0 wrangler secret put BOT_TOKEN
    if ($LASTEXITCODE) { throw 'Bot secret upload failed.' }
    $hookKey | & npx.cmd --yes -p node@22.24.0 -p wrangler@4.176.0 wrangler secret put WEBHOOK_SECRET
    if ($LASTEXITCODE) { throw 'Webhook secret upload failed.' }
    $null = Invoke-SpamShieldTelegram setWebhook @{url=$endpoint;secret_token=$hookKey;allowed_updates=@('message','business_connection','business_message');max_connections=1}
    $check = Invoke-SpamShieldTelegram getWebhookInfo @{}
    if ($check.url -ne $endpoint) { throw 'Webhook verification failed.' }
    Write-Host "Webhook registered. Open https://t.me/$($botInfo.username) and send /start."
} finally {
    $botKey = $null
    $hookKey = $null
}
