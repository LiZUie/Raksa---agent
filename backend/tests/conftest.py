import os

# Isolate offline pytest runs from local .env credentials (Supabase/Telegram)
os.environ["USE_INMEMORY_DB"] = "1"
os.environ["SUPABASE_URL"] = ""
os.environ["SUPABASE_KEY"] = ""
os.environ["TELEGRAM_BOT_TOKEN"] = ""
os.environ["TELEGRAM_CHAT_ID"] = ""
