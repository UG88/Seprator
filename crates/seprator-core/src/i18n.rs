//! 17-locale i18n dictionary validator.

use std::collections::{BTreeMap, BTreeSet};

use serde::{Deserialize, Serialize};
use serde_json::Value;
use thiserror::Error;

/// All 17 supported Seprator UI locales.
pub const SUPPORTED_LOCALES: [&str; 17] = [
    "ar", "cn", "de", "en", "es", "fr", "hi", "hu", "id", "it", "ja", "pl", "pt", "ru", "th",
    "tr", "tw",
];

#[derive(Debug, Error, PartialEq, Eq)]
pub enum I18nError {
    #[error("unsupported locale '{0}'")]
    UnsupportedLocale(String),
    #[error("invalid JSON in locale '{locale}': {message}")]
    InvalidJson { locale: String, message: String },
    #[error("locale '{0}' root must be a JSON object")]
    RootNotObject(String),
    #[error("reference locale 'en' is missing from bundle")]
    MissingReferenceEnglish,
}

/// Validation summary for a single locale compared against `en`.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct LocaleValidationReport {
    pub locale: String,
    pub total_reference_keys: usize,
    pub present_keys: usize,
    pub missing_keys: Vec<String>,
    pub extra_keys: Vec<String>,
    pub coverage_percent: f64,
    pub is_complete: bool,
}

/// Returns true if `code` is one of the 17 supported locales.
pub fn is_supported_locale(code: &str) -> bool {
    SUPPORTED_LOCALES.contains(&code)
}

/// Flattens a JSON object into dot-separated leaf keys.
pub fn extract_translation_keys(locale: &str, json_str: &str) -> Result<BTreeSet<String>, I18nError> {
    let value: Value = serde_json::from_str(json_str).map_err(|e| I18nError::InvalidJson {
        locale: locale.to_string(),
        message: e.to_string(),
    })?;
    let obj = value
        .as_object()
        .ok_or_else(|| I18nError::RootNotObject(locale.to_string()))?;

    let mut keys = BTreeSet::new();
    flatten_object(obj, String::new(), &mut keys);
    Ok(keys)
}

fn flatten_object(
    obj: &serde_json::Map<String, Value>,
    prefix: String,
    out: &mut BTreeSet<String>,
) {
    for (k, v) in obj {
        let full = if prefix.is_empty() {
            k.clone()
        } else {
            format!("{prefix}.{k}")
        };
        match v {
            Value::Object(nested) => flatten_object(nested, full, out),
            _ => {
                out.insert(full);
            }
        }
    }
}

/// Validates a target locale JSON dictionary against the reference `en` JSON dictionary.
pub fn validate_locale_json(
    locale: &str,
    reference_en_json: &str,
    target_json: &str,
) -> Result<LocaleValidationReport, I18nError> {
    if !is_supported_locale(locale) {
        return Err(I18nError::UnsupportedLocale(locale.to_string()));
    }
    let ref_keys = extract_translation_keys("en", reference_en_json)?;
    let target_keys = extract_translation_keys(locale, target_json)?;

    let missing_keys: Vec<String> = ref_keys.difference(&target_keys).cloned().collect();
    let extra_keys: Vec<String> = target_keys.difference(&ref_keys).cloned().collect();
    let total = ref_keys.len();
    let present = total.saturating_sub(missing_keys.len());
    let coverage_percent = if total == 0 {
        100.0
    } else {
        ((present as f64 / total as f64) * 10_000.0).round() / 100.0
    };

    Ok(LocaleValidationReport {
        locale: locale.to_string(),
        total_reference_keys: total,
        present_keys: present,
        is_complete: missing_keys.is_empty(),
        missing_keys,
        extra_keys,
        coverage_percent,
    })
}

/// Validates a map of `locale_code -> json_string` against `en`.
pub fn validate_locale_bundle(
    locales: &BTreeMap<String, String>,
) -> Result<Vec<LocaleValidationReport>, I18nError> {
    let en_json = locales.get("en").ok_or(I18nError::MissingReferenceEnglish)?;
    let mut reports = Vec::with_capacity(locales.len());
    for (code, json) in locales {
        reports.push(validate_locale_json(code, en_json, json)?);
    }
    Ok(reports)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn supported_locales_count_is_17() {
        assert_eq!(SUPPORTED_LOCALES.len(), 17);
        assert!(is_supported_locale("en"));
        assert!(is_supported_locale("ja"));
        assert!(!is_supported_locale("xx"));
    }

    #[test]
    fn validates_missing_and_extra_nested_keys() {
        let en = r#"{"nav":{"home":"Home","servers":"Servers"},"auth":{"login":"Sign In"}}"#;
        let de = r#"{"nav":{"home":"Startseite"},"auth":{"login":"Anmelden"},"extra":"X"}"#;

        let report = validate_locale_json("de", en, de).unwrap();
        assert_eq!(report.total_reference_keys, 3);
        assert_eq!(report.present_keys, 2);
        assert_eq!(report.missing_keys, vec!["nav.servers"]);
        assert_eq!(report.extra_keys, vec!["extra"]);
        assert!(!report.is_complete);
        assert!((report.coverage_percent - 66.67).abs() < 0.01);
    }

    #[test]
    fn bundle_validation_requires_english_reference() {
        let mut map = BTreeMap::new();
        map.insert("fr".to_string(), r#"{"hello":"Bonjour"}"#.to_string());
        assert_eq!(
            validate_locale_bundle(&map),
            Err(I18nError::MissingReferenceEnglish)
        );
    }
}
