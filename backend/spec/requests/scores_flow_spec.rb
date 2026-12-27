require "rails_helper"

RSpec.describe "Runs, scores and leaderboard" do
  let!(:game) { create(:game, slug: "breakout", status: "available") }
  let(:stats) { { level: 1, levelsCompleted: 0, bricksDestroyed: 20, timeSeconds: 60 } }

  before { Rack::Attack.cache.store.clear }

  def new_session
    session, token = PlayerSession.issue!
    [session, { "Authorization" => "Bearer #{token}" }]
  end

  def post_json(path, body, headers) = post(path, params: body.to_json, headers: headers.merge("Content-Type" => "application/json"))

  def start_run(headers, slug: "breakout")
    post_json("/api/games/#{slug}/runs", {}, headers)
    response.parsed_body.dig("data", "run_id")
  end

  def finish(run_id, headers, score: 50, stats: self.stats)
    post_json("/api/games/breakout/runs/#{run_id}/finish", { score: score, stats: stats }, headers)
  end

  # Make the server think the run began a while ago.
  def age(run_id, seconds = 90) = GameRun.find(run_id).update!(started_at: seconds.seconds.ago)

  describe "GET leaderboard" do
    it "is public and returns ranked top five" do
      6.times { |i| create(:score, game: game, score: (i + 1) * 10, player_name: "P#{i}") }
      get "/api/games/breakout/leaderboard"
      rows = response.parsed_body["data"]
      expect(response).to have_http_status(:ok)
      expect(rows.map { |r| r["score"] }).to eq([60, 50, 40, 30, 20])
      expect(rows.map { |r| r["rank"] }).to eq([1, 2, 3, 4, 5])
      expect(rows.first.keys).to match_array(%w[rank player_name score achieved_at])
    end

    it "404s for unknown games" do
      get "/api/games/nope/leaderboard"
      expect(response).to have_http_status(:not_found)
    end
  end

  describe "POST runs" do
    it "requires a session" do
      post "/api/games/breakout/runs"
      expect(response).to have_http_status(:unauthorized)
    end

    it "creates a run for an available game" do
      _, h = new_session
      expect { start_run(h) }.to change(GameRun, :count).by(1)
      expect(response).to have_http_status(:created)
    end

    it "refuses coming-soon games and unknown slugs" do
      create(:game, slug: "tetris", status: "coming_soon")
      _, h = new_session
      start_run(h, slug: "tetris")
      expect(response).to have_http_status(:unprocessable_content)
      expect(response.parsed_body.dig("error", "code")).to eq("game_unavailable")
      start_run(h, slug: "nope")
      expect(response).to have_http_status(:not_found)
    end
  end

  describe "full happy path" do
    it "finish → qualifies → submit → appears on the leaderboard" do
      session, h = new_session
      id = start_run(h)
      age(id)
      finish(id, h)
      expect(response).to have_http_status(:ok)
      expect(response.parsed_body["data"]).to eq("qualifies" => true, "rank" => 1)

      post_json("/api/games/breakout/scores", { run_id: id, player_name: "  Ana  ", score: 50 }, h)
      expect(response).to have_http_status(:created)
      data = response.parsed_body["data"]
      expect(data["score"]).to include("rank" => 1, "player_name" => "Ana", "score" => 50)
      expect(data["leaderboard"].size).to eq(1)

      saved = Score.last
      expect(saved).to have_attributes(game_id: game.id, session_identifier: session.id, game_run_id: id)
      expect(saved.stats).to include("bricksDestroyed" => 20)
      expect(GameRun.find(id).status).to eq("submitted")
    end
  end

  describe "score submission safeguards" do
    let(:session_headers) { new_session.last }

    def finished_run(headers, score: 50)
      id = start_run(headers)
      age(id)
      finish(id, headers, score: score)
      id
    end

    it "rejects implausible scores at finish and burns the run" do
      id = start_run(session_headers)
      age(id)
      finish(id, session_headers, score: 99_999)
      expect(response).to have_http_status(:unprocessable_content)
      expect(response.parsed_body.dig("error", "details", "reasons")).to include("score_inconsistent")
      expect(GameRun.find(id).status).to eq("rejected")
      post_json("/api/games/breakout/scores", { run_id: id, player_name: "X", score: 99_999 }, session_headers)
      expect(response).to have_http_status(:conflict)
    end

    it "rejects a score submitted too soon after starting" do
      id = start_run(session_headers)
      finish(id, session_headers)
      expect(response.parsed_body.dig("error", "details", "reasons")).to include("run_too_short")
    end

    it "cannot finish a run twice" do
      id = finished_run(session_headers)
      finish(id, session_headers, score: 70)
      expect(response).to have_http_status(:conflict)
      expect(response.parsed_body.dig("error", "code")).to eq("run_already_finished")
    end

    it "cannot submit before finishing" do
      id = start_run(session_headers)
      post_json("/api/games/breakout/scores", { run_id: id, player_name: "X", score: 50 }, session_headers)
      expect(response).to have_http_status(:conflict)
      expect(response.parsed_body.dig("error", "code")).to eq("run_not_finished")
    end

    it "does not trust the submitted score: it must match the validated one" do
      id = finished_run(session_headers, score: 50)
      post_json("/api/games/breakout/scores", { run_id: id, player_name: "X", score: 140 }, session_headers)
      expect(response).to have_http_status(:unprocessable_content)
      expect(response.parsed_body.dig("error", "code")).to eq("score_mismatch")
      expect(Score.count).to eq(0)
    end

    it "prevents duplicate submissions for the same run" do
      id = finished_run(session_headers)
      body = { run_id: id, player_name: "Ana", score: 50 }
      post_json("/api/games/breakout/scores", body, session_headers)
      expect(response).to have_http_status(:created)
      post_json("/api/games/breakout/scores", body, session_headers)
      expect(response).to have_http_status(:conflict)
      expect(response.parsed_body.dig("error", "code")).to eq("already_submitted")
      expect(Score.count).to eq(1)
    end

    it "does not let another session use someone else's run" do
      id = finished_run(session_headers)
      post_json("/api/games/breakout/scores", { run_id: id, player_name: "Eve", score: 50 }, new_session.last)
      expect(response).to have_http_status(:not_found)
      finish(id, new_session.last)
      expect(response).to have_http_status(:not_found)
    end

    it "does not let a run be used on another game's leaderboard" do
      create(:game, slug: "pong", status: "available")
      id = finished_run(session_headers)
      post_json("/api/games/pong/scores", { run_id: id, player_name: "X", score: 50 }, session_headers)
      expect(response).to have_http_status(:not_found)
    end

    it "validates names with translatable codes" do
      id = finished_run(session_headers)
      post_json("/api/games/breakout/scores", { run_id: id, player_name: "<b>", score: 50 }, session_headers)
      expect(response).to have_http_status(:unprocessable_content)
      expect(response.parsed_body.dig("error", "details", "player_name")).to eq(["invalid_characters"])
      post_json("/api/games/breakout/scores", { run_id: id, player_name: "", score: 50 }, session_headers)
      expect(response.parsed_body.dig("error", "details", "player_name")).to eq(["blank"])
      # the run is still usable after a validation error
      post_json("/api/games/breakout/scores", { run_id: id, player_name: "Ok", score: 50 }, session_headers)
      expect(response).to have_http_status(:created)
    end

    it "rejects non-qualifying scores when the board is full" do
      [100, 90, 80, 70, 60].each { |s| create(:score, game: game, score: s) }
      id = finished_run(session_headers, score: 50)
      expect(response.parsed_body["data"]).to eq("qualifies" => false, "rank" => nil)
      post_json("/api/games/breakout/scores", { run_id: id, player_name: "Low", score: 50 }, session_headers)
      expect(response.parsed_body.dig("error", "code")).to eq("not_qualified")
    end

    it "rejects malformed payloads and bad ids without server errors" do
      post_json("/api/games/breakout/scores", { player_name: "x" }, session_headers)
      expect(response).to have_http_status(:not_found)
      post_json("/api/games/breakout/runs/not-a-uuid/finish", { score: 1 }, session_headers)
      expect(response).to have_http_status(:not_found)
      id = start_run(session_headers)
      post_json("/api/games/breakout/runs/#{id}/finish", { score: "lots", stats: [] }, session_headers)
      expect(response).to have_http_status(:unprocessable_content)
    end
  end

  describe "rate limiting" do
    it "throttles score submissions per IP" do
      _, h = new_session
      id = start_run(h)
      Rack::Attack::SCORE_IP_LIMIT.times { post_json("/api/games/breakout/scores", { run_id: id }, h) }
      post_json("/api/games/breakout/scores", { run_id: id }, h)
      expect(response).to have_http_status(:too_many_requests)
      expect(response.parsed_body.dig("error", "code")).to eq("rate_limited")
    end

    it "throttles run creation per IP" do
      _, h = new_session
      (Rack::Attack::RUN_LIMIT * 2).times { post_json("/api/games/breakout/runs", {}, h) }
      post_json("/api/games/breakout/runs", {}, h)
      expect(response).to have_http_status(:too_many_requests)
    end
  end
end
