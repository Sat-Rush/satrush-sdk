import { AFFILIATE_TAG_MAX_LEN, AFFILIATE_TAG_MIN_LEN } from '../constants';

/** Throws unless `tag` follows the program's rules for affiliate tags. */
export function validateAffiliateTag(tag: string): void {
  if (
    tag.length < AFFILIATE_TAG_MIN_LEN ||
    tag.length > AFFILIATE_TAG_MAX_LEN
  ) {
    throw new Error(
      `affiliate tag must be ${AFFILIATE_TAG_MIN_LEN}-${AFFILIATE_TAG_MAX_LEN} characters, got ${tag.length}`
    );
  }
  if (!/^[a-z0-9_-]+$/.test(tag)) {
    throw new Error("affiliate tag may only contain a-z, 0-9, '_' or '-'");
  }
}
