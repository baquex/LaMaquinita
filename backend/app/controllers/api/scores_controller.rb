module Api
  class ScoresController < BaseController
    before_action :authenticate_session!

    # POST /api/games/:slug/scores  { run_id, player_name, score }
    # Only a finished, validated, qualifying run owned by this session can be submitted, once.
    def create
      game = find_game
      run = current_session.game_runs.where(game: game).find(json_body["run_id"])
      name = Scores::NameSanitizer.call(json_body["player_name"])
      board = Scores::Leaderboard.new(game)
      created = nil

      run.with_lock do
        return render_error("already_submitted", status: :conflict) if run.submitted?
        return render_error("run_not_finished", status: :conflict) unless run.finished?
        return render_error("score_mismatch", status: :unprocessable_content) unless json_body["score"] == run.validated_score
        unless name.valid?
          return render_error("validation_failed", status: :unprocessable_content, details: { player_name: name.errors })
        end
        return render_error("not_qualified", status: :unprocessable_content) unless board.qualifies?(run.validated_score)

        created = Score.create!(
          game: game, game_run: run, player_name: name.name, score: run.validated_score,
          achieved_at: run.finished_at, session_identifier: current_session.id, stats: run.stats
        )
        run.update!(status: "submitted")
      end

      rank = board.top.pluck(:id).index(created.id)&.+(1)
      render_data(
        { score: ScoreSerializer.call(created, rank: rank), leaderboard: ScoreSerializer.list(board.top) },
        status: :created
      )
    rescue ActiveRecord::RecordNotUnique
      render_error("already_submitted", status: :conflict)
    end
  end
end
