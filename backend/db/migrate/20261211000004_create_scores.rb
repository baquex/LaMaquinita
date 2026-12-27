class CreateScores < ActiveRecord::Migration[8.1]
  def change
    create_table :scores do |t|
      t.references :game, null: false, foreign_key: true
      # UNIQUE: a completed run can produce at most one leaderboard entry.
      t.references :game_run, null: false, foreign_key: true, type: :uuid, index: { unique: true }
      t.string :player_name, null: false
      t.integer :score, null: false
      t.datetime :achieved_at, null: false
      t.uuid :session_identifier, null: false
      # Game-specific stats (levels, bricks, ...) without schema changes per game.
      t.jsonb :stats, null: false, default: {}
      t.timestamps
    end

    # Serves the top-N query as an index scan. Order = documented tie-break rule.
    add_index :scores, %i[game_id score achieved_at id],
              order: { score: :desc }, name: "index_scores_leaderboard"
    add_check_constraint :scores, "char_length(player_name) BETWEEN 1 AND 20", name: "scores_player_name_length"
    add_check_constraint :scores, "score >= 0", name: "scores_score_check"
  end
end
