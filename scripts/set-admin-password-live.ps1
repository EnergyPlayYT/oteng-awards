# Ändert das Admin-Passwort der LIVE-Seite (Vercel + Neon).
# Holt die Datenbank-Verbindung kurz von Vercel, fragt das neue Passwort verdeckt ab
# und löscht die Verbindungsdaten danach wieder.
$ErrorActionPreference = "Stop"
Set-Location (Join-Path $PSScriptRoot "..")
$tmp = Join-Path $env:TEMP ("oa-prod-env-" + [guid]::NewGuid() + ".env")
try {
    vercel env pull $tmp --environment=production --yes | Out-Null
    node scripts/set-admin-password.mjs --env-file $tmp
}
finally {
    if (Test-Path $tmp) { Remove-Item $tmp -Force }
}
