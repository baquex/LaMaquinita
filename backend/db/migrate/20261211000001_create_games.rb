class CreateGames < ActiveRecord::Migration[8.1]
  def change
    create_table :games do |t|
      t.string :slug, null: false
      t.string :name, null: false
      t.text :description
      t.string :thumbnail_url
      t.string :status, null: false, default: "coming_soon"
      t.integer :position, null: false, default: 0
      # Game-specific, non-relational settings (e.g. score validation limits).
      t.jsonb :config, null: false, default: {}
      t.timestamps
    end

    add_index :games, :slug, unique: true
    add_index :games, :position
    add_check_constraint :games, "status IN ('available', 'coming_soon')", name: "games_status_check"
  end
end
