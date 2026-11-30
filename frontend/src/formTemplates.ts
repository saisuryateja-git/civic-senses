/**
 * Filled-form templates. Coordinates are in PDF points with the origin at the
 * top-left of the page, measured against the scanned form page it draws on.
 */

export type FormRow = {
  /** snake_case answer keys that belong on this row, most specific first. */
  keys: string[];
  /** Left edge of the value, in points from the page's left edge. */
  x: number;
  /** Text baseline, in points from the page's top edge. */
  y: number;
  /** Widest the value may be before the font shrinks or the text wraps. */
  width: number;
  /** Font size in points. */
  size?: number;
  /** How many lines the value may use. */
  lines?: number;
};

export type FormTemplate = {
  id: string;
  /** Matched against the form name sent by the voice agent. */
  match: RegExp;
  pageWidth: number;
  pageHeight: number;
  pages: string[];
  /** Rows are drawn on this page index. */
  page: number;
  rows: FormRow[];
  /** Rows whose keys are absent are skipped. */
  skip?: boolean;
};

const DEATH_CERTIFICATE: FormTemplate = {
  id: 'cdma-death-certificate',
  match: /death\s*(certificate|registration)/i,
  pageWidth: 468,
  pageHeight: 580.56,
  pages: ['/forms/cdma-death-certificate-1.png', '/forms/cdma-death-certificate-2.png'],
  page: 0,
  rows: [
    { keys: ['circle_locality', 'locality', 'circle'], x: 161, y: 131, width: 293 },
    { keys: ['date_of_death', 'death_date'], x: 162, y: 157.3, width: 291 },
    { keys: ['deceased_name', 'name_of_deceased', 'name_of_the_deceased'], x: 161, y: 177.1, width: 291 },
    { keys: ['deceased_sex', 'sex_of_deceased', 'sex_of_the_deceased', 'sex', 'gender'], x: 163, y: 197.3, width: 290 },
    { keys: ['father_name', 'name_of_father', 'fathers_name'], x: 227, y: 217.1, width: 225 },
    { keys: ['mother_name', 'name_of_mother'], x: 160, y: 236.9, width: 292 },
    { keys: ['place_of_death'], x: 160, y: 256.7, width: 292 },
    { keys: ['hospital_name', 'hospital_institution_name', 'hospital', 'institution_name'], x: 196, y: 318.6, width: 255 },
    { keys: ['house_address', 'address_of_house'], x: 196, y: 338, width: 255, lines: 2 },
    { keys: ['other_place', 'other_location'], x: 196, y: 358.2, width: 255 },
    { keys: ['copies_required', 'no_of_copies', 'number_of_copies', 'copies'], x: 196, y: 377.6, width: 255 },
    { keys: ['courier_yes_no', 'by_courier', 'courier'], x: 386, y: 418, width: 70 },
    { keys: ['courier_address', 'courier_name_address', 'delivery_address'], x: 32, y: 448, width: 400, lines: 2 },
    { keys: ['applicant_name_address', 'applicant_name', 'name_and_address'], x: 101, y: 494.6, width: 190 },
    { keys: ['telephone', 'telephone_no', 'phone', 'mobile_number', 'mobile', 'contact_number'], x: 87, y: 517, width: 128 },
  ],
};

export const FORM_TEMPLATES: FormTemplate[] = [DEATH_CERTIFICATE];

/** Answers whose keys are missing from a row list are simply not printed. */
export function findFormTemplate(formName: string): FormTemplate | null {
  const name = (formName || '').trim();
  if (!name) return null;
  return FORM_TEMPLATES.find(template => template.match.test(name)) || null;
}

export function normaliseKey(label: string): string {
  return (label || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}
