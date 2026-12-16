use crate::{AFFILIATE_TAG_MAX_LEN, AFFILIATE_TAG_MIN_LEN};

/// Check that `tag` follows the program's rules for affiliate tags.
pub fn validate_affiliate_tag(tag: &str) -> Result<(), String> {
    if tag.len() < AFFILIATE_TAG_MIN_LEN || tag.len() > AFFILIATE_TAG_MAX_LEN {
        return Err(format!(
            "affiliate tag must be {AFFILIATE_TAG_MIN_LEN}-{AFFILIATE_TAG_MAX_LEN} characters, got {}",
            tag.len()
        ));
    }
    if let Some(bad) = tag
        .chars()
        .find(|c| !(c.is_ascii_lowercase() || c.is_ascii_digit() || *c == '_' || *c == '-'))
    {
        return Err(format!("affiliate tag may only contain a-z, 0-9, '_' or '-'; found {bad:?}"));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn validate_affiliate_tag_accepts_the_charset_at_both_bounds() {
        validate_affiliate_tag("a_0").unwrap();
        validate_affiliate_tag("abcdefgh12345_-z").unwrap();
    }

    #[test]
    fn validate_affiliate_tag_rejects_bad_lengths_and_charsets() {
        assert!(validate_affiliate_tag("ab").is_err(), "too short");
        assert!(validate_affiliate_tag("abcdefgh12345_-zx").is_err(), "17 bytes");
        assert!(validate_affiliate_tag("ABC").is_err(), "uppercase");
        assert!(validate_affiliate_tag("a.b").is_err(), "dot");
        assert!(validate_affiliate_tag("").is_err(), "empty");
    }

    #[test]
    fn validate_affiliate_tag_rejects_tags_that_would_panic_the_derivation() {
        // Over the 32-byte seed limit `find_program_address` panics, so the
        // guard has to reject it before the derivation is ever attempted.
        assert!(validate_affiliate_tag(&"a".repeat(40)).is_err());
    }
}
