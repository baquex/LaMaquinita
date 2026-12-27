# Rate limiting. Limits are intentionally conservative defaults and can be tuned
# via ENV without code changes.
class Rack::Attack
  Rack::Attack.cache.store = ActiveSupport::Cache::MemoryStore.new

  SESSION_LIMIT = ENV.fetch("RATE_LIMIT_SESSIONS_PER_MINUTE", 20).to_i

  throttle("sessions/ip", limit: SESSION_LIMIT, period: 60) do |req|
    req.ip if req.post? && req.path == "/api/sessions"
  end

  RUN_LIMIT = ENV.fetch("RATE_LIMIT_RUNS_PER_MINUTE", 30).to_i
  SCORE_IP_LIMIT = ENV.fetch("RATE_LIMIT_SCORES_PER_MINUTE", 5).to_i
  SCORE_SESSION_LIMIT = ENV.fetch("RATE_LIMIT_SCORES_PER_HOUR_PER_SESSION", 20).to_i

  # Starting runs and finishing them (the score-validation endpoints).
  throttle("runs/ip", limit: RUN_LIMIT * 2, period: 60) do |req|
    req.ip if req.post? && req.path.match?(%r{\A/api/games/[^/]+/runs})
  end

  # Score submission is stricter: per IP per minute, and per anonymous session per hour.
  throttle("scores/ip", limit: SCORE_IP_LIMIT, period: 60) do |req|
    req.ip if req.post? && req.path.match?(%r{\A/api/games/[^/]+/scores\z})
  end
  throttle("scores/session", limit: SCORE_SESSION_LIMIT, period: 3600) do |req|
    if req.post? && req.path.match?(%r{\A/api/games/[^/]+/scores\z})
      token = req.get_header("HTTP_AUTHORIZATION").to_s[/\ABearer (.+)\z/, 1]
      Digest::SHA256.hexdigest(token) if token
    end
  end

  self.throttled_responder = lambda do |request|
    retry_after = (request.env["rack.attack.match_data"] || {})[:period].to_i
    body = { error: { code: "rate_limited", message_key: "errors.rate_limited", details: {} } }.to_json
    [429, { "Content-Type" => "application/json", "Retry-After" => retry_after.to_s }, [body]]
  end
end
