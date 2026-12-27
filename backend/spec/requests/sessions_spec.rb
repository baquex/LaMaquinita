require "rails_helper"

RSpec.describe "Sessions API" do
  it "issues an anonymous session token" do
    expect { post "/api/sessions" }.to change(PlayerSession, :count).by(1)
    expect(response).to have_http_status(:created)
    data = response.parsed_body["data"]
    expect(PlayerSession.authenticate(data["token"])&.id).to eq(data["session_id"])
  end

  it "rate limits session creation per IP" do
    Rack::Attack.cache.store.clear
    Rack::Attack::SESSION_LIMIT.times { post "/api/sessions" }
    post "/api/sessions"
    expect(response).to have_http_status(:too_many_requests)
    expect(response.parsed_body.dig("error", "code")).to eq("rate_limited")
    expect(response.headers["Retry-After"]).to be_present
  ensure
    Rack::Attack.cache.store.clear
  end
end
