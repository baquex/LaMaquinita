Rails.application.routes.draw do
  get "up" => "rails/health#show", as: :rails_health_check

  namespace :api do
    # Lets the local launcher script notice that the browser tab was closed (see Presence).
    resource :presence, only: %i[show create], controller: "presence" do
      post :bye
    end
    resources :sessions, only: :create
    resources :games, only: %i[index show], param: :slug do
      get :leaderboard, on: :member, to: "leaderboards#show"
      resources :runs, only: :create, controller: "game_runs" do
        post :finish, on: :member
      end
      resources :scores, only: :create
    end
  end
end
