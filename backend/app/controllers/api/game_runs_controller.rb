module Api
  class GameRunsController < BaseController
    before_action :authenticate_session!

    # POST /api/games/:slug/runs: called when the player presses Start New Game.
    def create
      game = find_game
      return render_error("game_unavailable", status: :unprocessable_content) unless game.available?

      run = current_session.game_runs.create!(game: game, started_at: Time.current)
      render_data({ run_id: run.id }, status: :created)
    end

    # POST /api/games/:slug/runs/:id/finish  { score, stats }
    # The server validates plausibility, stores the result on the run, and says whether it qualifies.
    def finish
      game = find_game
      run = current_session.game_runs.where(game: game).find(params[:id])

      run.with_lock do
        return render_error("run_already_finished", status: :conflict) unless run.started?

        score = json_body["score"]
        errors = Scores::Validator.call(game, run, score, json_body["stats"])
        if errors.any?
          run.update!(status: "rejected", finished_at: Time.current)
          return render_error("invalid_score", status: :unprocessable_content, details: { reasons: errors })
        end

        run.update!(status: "finished", finished_at: Time.current, validated_score: score, stats: json_body["stats"])
      end

      board = Scores::Leaderboard.new(game)
      qualifies = board.qualifies?(run.validated_score)
      render_data({ qualifies: qualifies, rank: qualifies ? board.rank_for(run.validated_score) : nil })
    end
  end
end
