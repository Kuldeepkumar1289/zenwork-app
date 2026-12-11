import json
import os
import urllib.error
import urllib.request


# === ZEN_EMAIL_KILL_SWITCH_START ===
import os as _zen_os
import logging as _zen_logging

# === ZEN_TERMINAL_EMAIL_OFF_START ===
import os as _zen_os
import logging as _zen_logging

def _zen_email_blocked() -> bool:
    # Default True so emails stay off purely from code until explicitly enabled with "false"/"0"
    val = str(_zen_os.getenv("EMAIL_SENDING_ENABLED", "false")).strip().lower()
    if val in ("1", "true", "yes", "on"):
        return False
    disable_val = str(_zen_os.getenv("DISABLE_EMAILS", "true")).strip().lower()
    return disable_val not in ("0", "false", "no", "off")
# === ZEN_TERMINAL_EMAIL_OFF_END ===


def _zen_emails_suppressed() -> bool:
    raw = str(_zen_os.getenv("DISABLE_EMAILS", "true")).strip().lower()
    if raw in ("1", "true", "yes", "on"):
        return True
    enabled_raw = str(_zen_os.getenv("EMAIL_NOTIFICATIONS_ENABLED", "")).strip().lower()
    if enabled_raw in ("0", "false", "no", "off"):
        return True
    return False
# === ZEN_EMAIL_KILL_SWITCH_END ===


BREVO_API_KEY = os.getenv("BREVO_API_KEY", "").strip()
FROM_EMAIL = (
    os.getenv("FROM_EMAIL")
    or os.getenv("BREVO_SENDER_EMAIL")
    or "no-reply@zenwork.com"
).strip()
FROM_NAME = os.getenv("FROM_NAME", "Zenwork Workspace").strip()
BREVO_API_URL = "https://api.brevo.com/v3/smtp/email"


def send_email_alert(to_email: str, subject: str, html_body: str) -> bool:
    """
    Sends transactional emails via Brevo HTTPS API v3.
    Falls back to console log if BREVO_API_KEY is not configured.
    """
    if not BREVO_API_KEY:
        print("\n[EMAIL DISPATCH SIMULATION — Set BREVO_API_KEY for live delivery]")
        print(f"To: {to_email}")
        print(f"Subject: {subject}")
        print(f"Body Preview: {html_body[:120]}...\n")
        return True

    payload = {
        "sender": {"name": FROM_NAME, "email": FROM_EMAIL},
        "to": [{"email": to_email}],
        "subject": subject,
        "htmlContent": html_body,
    }

    req = urllib.request.Request(
        BREVO_API_URL,
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "accept": "application/json",
            "api-key": BREVO_API_KEY,
            "content-type": "application/json",
        },
        method="POST",
    )

    try:
        with urllib.request.urlopen(req, timeout=12) as resp:
            return 200 <= resp.status < 300
    except urllib.error.HTTPError as e:
        err_detail = e.read().decode("utf-8", errors="ignore")
        print(f"Brevo API error ({e.code}) sending to {to_email}: {err_detail}")
        return False
    except Exception as e:
        print(f"Failed to send email via Brevo to {to_email}: {e}")
        return False