module Api
  class LeaderboardsController < BaseController
    def show
      render_data(ScoreSerializer.list(Scores::Leaderboard.new(find_game).top))
    end
  end
end
