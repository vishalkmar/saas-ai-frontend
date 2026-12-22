import { describe, expect, it } from 'vitest';

import { parseContacts, parseDetails } from '@/lib/calling-contacts.js';

/** Lists of people as they really arrive (2026-12-21). */
describe('parseContacts', () => {
  it('reads a CSV with headings in any order, and keeps extra columns as details', () => {
    const { contacts, details } = parseContacts('\uFEFFName,City,Mobile No\r\nMeera,"Pune, MH",98765 43210\r\nRavi,,9876543211\r\n');
    expect(details).toEqual(['City']);
    expect(contacts).toEqual([
      { phone: '98765 43210', name: 'Meera', context: { City: 'Pune, MH' } },
      { phone: '9876543211', name: 'Ravi' },
    ]);
  });

  it('reads cells copied from a spreadsheet, and plain numbers', () => {
    expect(parseContacts('9876543210\tMeera').contacts).toEqual([{ phone: '9876543210', name: 'Meera' }]);
    expect(parseContacts('9876543210\n\n+91 98765 43211\n').contacts).toEqual([
      { phone: '9876543210' },
      { phone: '+91 98765 43211' },
    ]);
  });

  it('does not take the "Contact Name" column for the phone number', () => {
    expect(parseContacts('Contact Name,Contact Number\nMeera,9876543210').contacts).toEqual([
      { phone: '9876543210', name: 'Meera' },
    ]);
  });

  it('honours quotes, and says nothing about nothing', () => {
    expect(parseContacts('phone,note\n9876543210,"said ""call\nlater"""').contacts[0].context).toEqual({
      note: 'said "call\nlater"',
    });
    expect(parseContacts('  ')).toEqual({ contacts: [], details: [] });
  });
});

it('parseDetails reads "name: value" lines and ignores the rest', () => {
  expect(parseDetails('trip: Goa\ntime: 10:30\nnonsense\n: x')).toEqual({ trip: 'Goa', time: '10:30' });
});
