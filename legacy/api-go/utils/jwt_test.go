package utils

import "testing"

// Token issued by the Rust API (apps/api/src/auth/jwt.rs, rust_fixture_for_go_is_current):
// the Go API must keep accepting it so sessions survive the cutover (and a rollback).
// Expires 2100-01-01; the Rust test pins the same string.
const rustIssuedToken = "eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9.eyJ1c2VyX2lkIjo0MiwiZW1haWwiOiJydXN0QGNvbnRyYWN0LnRlc3QiLCJkaXNwbGF5X25hbWUiOiJSdXN0IFVzZXIiLCJpc3MiOiJhbGFjYXJ0ZS1hcGkiLCJzdWIiOiI0MiIsImV4cCI6NDEwMjQ0NDgwMCwiaWF0Ijo0MTAyMzU4NDAwfQ.9egWFNJJC38GG1__VgIA8rGrF50OAS4kA5EcjV0UkNg"

func TestValidateJWTAcceptsTokenIssuedByRust(t *testing.T) {
	t.Setenv("JWT_SECRET_KEY", "contract-test-secret")

	claims, err := ValidateJWT(rustIssuedToken)
	if err != nil {
		t.Fatalf("rust token rejected: %v", err)
	}
	if claims.UserID != 42 || claims.Email != "rust@contract.test" || claims.DisplayName != "Rust User" {
		t.Fatalf("unexpected claims: %+v", claims)
	}
	if claims.Issuer != "alacarte-api" || claims.Subject != "42" {
		t.Fatalf("unexpected registered claims: %+v", claims.RegisteredClaims)
	}

	t.Setenv("JWT_SECRET_KEY", "another-secret")
	if _, err := ValidateJWT(rustIssuedToken); err == nil {
		t.Fatal("token accepted with the wrong secret")
	}
}
