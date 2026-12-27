require "rails_helper"

RSpec.describe "Presence", type: :request do
  before { Presence.reset! }
  after { Presence.reset! }

  # Moves the module's clock forward (rather than stubbing Process.clock_gettime, which Rails also uses).
  def advance(seconds)
    @offset = (@offset || 0) + seconds
    real = Process.clock_gettime(Process::CLOCK_MONOTONIC)
    allow(Presence).to receive(:now).and_return(real + @offset)
  end

  it "is not stale right after a heartbeat" do
    post "/api/presence"
    expect(response).to have_http_status(:no_content)
    get "/api/presence"
    expect(response.parsed_body["data"]).to include("stale" => false)
  end

  it "goes stale when heartbeats stop for too long" do
    post "/api/presence"
    advance(Presence::TIMEOUT_SECONDS + 1)
    get "/api/presence"
    expect(response.parsed_body["data"]["stale"]).to be(true)
  end

  it "goes stale shortly after the tab says bye, but not before the grace period" do
    post "/api/presence"
    post "/api/presence/bye"
    expect(response).to have_http_status(:no_content)
    advance(Presence::CLOSE_GRACE_SECONDS - 1)
    expect(Presence.stale?).to be(false)
    advance(Presence::CLOSE_GRACE_SECONDS + 1)
    expect(Presence.stale?).to be(true)
  end

  it "ignores a bye when a new heartbeat follows (page reload)" do
    post "/api/presence"
    post "/api/presence/bye"
    post "/api/presence"
    advance(Presence::CLOSE_GRACE_SECONDS + 1)
    expect(Presence.stale?).to be(false)
  end
end
