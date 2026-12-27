# Origins allowed to call the API cross-origin. In development the Vite proxy
# makes requests same-origin, so this is only needed when the frontend is hosted
# on a different origin. Comma-separated list in CORS_ORIGINS.
origins = ENV.fetch("CORS_ORIGINS", "").split(",").map(&:strip).reject(&:empty?)

unless origins.empty?
  Rails.application.config.middleware.insert_before 0, Rack::Cors do
    allow do
      origins(*origins)
      resource "/api/*",
        headers: :any,
        methods: %i[get post options],
        expose: %w[Retry-After]
    end
  end
end
