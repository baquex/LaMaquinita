module Api
  class GamesController < BaseController
    def index
      render_data(Game.ordered.map { |g| GameSerializer.call(g) })
    end

    def show
      render_data(GameSerializer.call(Game.find_by!(slug: params[:slug])))
    end
  end
end
