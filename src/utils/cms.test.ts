import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SITE_ASSETS, sanitizePublicAssetUrl, validateInquiryPayload } from './cms';

test('sanitizePublicAssetUrl accepts safe local assets, https URLs, and raster base64, rejecting dangerous schemes', () => {
  assert.equal(
    sanitizePublicAssetUrl('/src/assets/images/hero.jpg', DEFAULT_SITE_ASSETS.hero),
    '/src/assets/images/hero.jpg'
  );
  assert.equal(
    sanitizePublicAssetUrl('https://cdn.example.com/bag-photo.jpg', DEFAULT_SITE_ASSETS.hero),
    'https://cdn.example.com/bag-photo.jpg'
  );
  assert.equal(
    sanitizePublicAssetUrl('data:image/png;base64,iVBORw0KGgo=', DEFAULT_SITE_ASSETS.hero),
    'data:image/png;base64,iVBORw0KGgo='
  );
  assert.equal(
    sanitizePublicAssetUrl('javascript:alert(1)', DEFAULT_SITE_ASSETS.hero),
    DEFAULT_SITE_ASSETS.hero
  );
  assert.equal(
    sanitizePublicAssetUrl('data:image/svg+xml;base64,PHN2Zz4=', DEFAULT_SITE_ASSETS.hero),
    DEFAULT_SITE_ASSETS.hero
  );
  assert.equal(
    sanitizePublicAssetUrl('/src/../secret.txt', DEFAULT_SITE_ASSETS.hero),
    DEFAULT_SITE_ASSETS.hero
  );
});

test('validateInquiryPayload checks required fields, phone digits, email syntax, and division normalization', () => {
  const badName = validateInquiryPayload({ name: 'A', phone: '+923001234567', message: 'Need bags' });
  assert.equal(badName.valid, false);

  const badPhone = validateInquiryPayload({ name: 'Usman', phone: '123', message: 'Need doors' });
  assert.equal(badPhone.valid, false);

  const badEmail = validateInquiryPayload({
    name: 'Usman Tariq',
    phone: '+92-300-8451200',
    email: 'not-an-email',
    message: 'Need 10,000 kraft bags quote',
  });
  assert.equal(badEmail.valid, false);

  const valid = validateInquiryPayload({
    name: 'Hassan Raza',
    phone: '+92-300-4455667',
    email: 'hassan@example.com',
    division: 'Bag Factory',
    subject: '20,000 Kraft Bags',
    message: 'Looking for repeat blueprint pricing on 170 GSM virgin kraft.',
  });
  assert.equal(valid.valid, true);
  assert.equal(valid.sanitized?.division, 'Bag Factory');
  assert.equal(valid.sanitized?.name, 'Hassan Raza');
});
