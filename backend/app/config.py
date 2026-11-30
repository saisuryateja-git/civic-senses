from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    app_name: str = "Civic Senses API"
    cors_origins: str = "http://localhost:5173"
    ai_base_url: str = ""
    ai_api_key: str = ""
    ai_model: str = ""
    livekit_url: str = ""
    livekit_api_key: str = ""
    livekit_api_secret: str = ""
    max_upload_mb: int = 12
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

settings = Settings()
