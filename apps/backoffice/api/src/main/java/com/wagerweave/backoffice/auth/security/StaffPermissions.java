package com.wagerweave.backoffice.auth.security;

import java.util.Set;

public final class StaffPermissions {

    public static final String STAFF = "ROLE_PROVIDER_STAFF";

    public static final String GAMES = "games.manage";

    public static final String OPERATORS = "operators.manage";

    public static final String PROMOTIONS = "promotions.manage";

    public static final String LIMITS = "limits.manage";

    static final Set<String> MANAGE = Set.of(GAMES, OPERATORS, PROMOTIONS, LIMITS);

    private StaffPermissions() {
    }

}
