module Api
  class SessionsController < BaseController
    def create
      session, token = PlayerSession.issue!
      render_data({ session_id: session.id, token: token }, status: :created)
    end
  end
end
