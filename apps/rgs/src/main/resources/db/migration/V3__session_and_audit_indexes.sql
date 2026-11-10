CREATE INDEX sessions_operator_player ON rgs.sessions(operator_id, player_id)
    WHERE launch_digest IS NOT NULL OR session_digest IS NOT NULL;

CREATE INDEX operator_events_history ON rgs.operator_events(operator_id, id DESC);
