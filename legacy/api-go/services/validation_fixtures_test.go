package services

import (
	"encoding/json"
	"os"
	"reflect"
	"sort"
	"testing"

	"github.com/davidcharbonnier/alacarte-api/models"
)

// Shared with the Rust API (apps/api/tests/validation.rs): both validation engines must
// give these exact errors, so changing a rule means changing the fixture in both.
const validationFixtures = "../../../apps/api/tests/fixtures/validation.json"

type fixtureField struct {
	Key           string          `json:"key"`
	Label         string          `json:"label"`
	FieldType     string          `json:"field_type"`
	Required      bool            `json:"required"`
	Validation    json.RawMessage `json:"validation"`
	ValidationRaw *string         `json:"validation_raw"`
	Options       json.RawMessage `json:"options"`
	OptionsRaw    *string         `json:"options_raw"`
}

type fixtureSchema struct {
	IsActive *bool          `json:"is_active"`
	Fields   []fixtureField `json:"fields"`
}

type fixtureCase struct {
	Name   string                   `json:"name"`
	Mode   string                   `json:"mode"`
	Schema string                   `json:"schema"`
	Input  map[string]interface{}   `json:"input"`
	Errors []map[string]interface{} `json:"errors"`
}

func rawOr(raw json.RawMessage, text *string) *string {
	if text != nil {
		return text
	}
	if raw == nil {
		return nil
	}
	s := string(raw)
	return &s
}

func sortErrors(errs []map[string]interface{}) {
	sort.SliceStable(errs, func(i, j int) bool {
		a, b := errs[i], errs[j]
		if a["field"] != b["field"] {
			return a["field"].(string) < b["field"].(string)
		}
		return a["code"].(string) < b["code"].(string)
	})
}

func TestValidationEngine_SharedFixtures(t *testing.T) {
	data, err := os.ReadFile(validationFixtures)
	if err != nil {
		t.Fatal(err)
	}
	var fixtures struct {
		Schemas map[string]fixtureSchema `json:"schemas"`
		Cases   []fixtureCase            `json:"cases"`
	}
	if err := json.Unmarshal(data, &fixtures); err != nil {
		t.Fatal(err)
	}

	ResetGlobalRegistry()
	registry := GetSchemaRegistry()
	for name, s := range fixtures.Schemas {
		cached := &CachedSchema{Schema: &models.ItemTypeSchema{Name: name, IsActive: s.IsActive == nil || *s.IsActive}}
		for _, f := range s.Fields {
			cached.Fields = append(cached.Fields, &models.ItemTypeField{
				Key:        f.Key,
				Label:      f.Label,
				FieldType:  models.FieldType(f.FieldType),
				Required:   f.Required,
				Validation: rawOr(f.Validation, f.ValidationRaw),
				Options:    rawOr(f.Options, f.OptionsRaw),
			})
		}
		registry.schemas[name] = cached
	}
	engine := NewValidationEngine(registry)

	for _, c := range fixtures.Cases {
		t.Run(c.Name, func(t *testing.T) {
			var result *ValidationResult
			if c.Mode == "update" {
				result = engine.ValidateUpdate(c.Schema, c.Input)
			} else {
				result = engine.ValidateCreate(c.Schema, c.Input)
			}
			encoded, err := json.Marshal(result.Errors)
			if err != nil {
				t.Fatal(err)
			}
			got := []map[string]interface{}{}
			if err := json.Unmarshal(encoded, &got); err != nil {
				t.Fatal(err)
			}
			want := c.Errors
			sortErrors(got)
			sortErrors(want)
			if !reflect.DeepEqual(got, want) {
				t.Errorf("errors differ\n got: %v\nwant: %v", got, want)
			}
			if result.Valid != (len(c.Errors) == 0) {
				t.Errorf("valid = %v with %d expected errors", result.Valid, len(c.Errors))
			}
		})
	}
}
