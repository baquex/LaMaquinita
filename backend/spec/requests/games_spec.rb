require "rails_helper"

RSpec.describe "Games API" do
  let!(:breakout) { create(:game, slug: "breakout", name: "Breakout", position: 0) }
  let!(:tetris) { create(:game, slug: "tetris", name: "Tetris", status: "coming_soon", position: 1) }

  it "lists games ordered, with status" do
    get "/api/games"
    expect(response).to have_http_status(:ok)
    data = response.parsed_body["data"]
    expect(data.map { |g| g["slug"] }).to eq(%w[breakout tetris])
    expect(data.last["status"]).to eq("coming_soon")
    expect(data.first.keys).to match_array(%w[slug name description thumbnail_url status])
  end

  it "shows a game by slug" do
    get "/api/games/breakout"
    expect(response).to have_http_status(:ok)
    expect(response.parsed_body.dig("data", "name")).to eq("Breakout")
  end

  it "returns a stable 404 error for unknown slugs" do
    get "/api/games/nope"
    expect(response).to have_http_status(:not_found)
    expect(response.parsed_body["error"]).to include("code" => "not_found", "message_key" => "errors.not_found")
  end
end
