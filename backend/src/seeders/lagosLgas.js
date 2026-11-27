/**
 * The 20 statutory Local Government Areas of Lagos State.
 *
 * `code` is an internal platform reference code. `inecCode` is the INEC state-LGA delimitation
 * prefix (24-01 to 24-20), confirmed against the INEC mock BVAS polling-unit list.
 * `referencePoint` is an APPROXIMATE LGA reference point used only to place the
 * LGA-level coverage marker on the overview map. It is not a polling-unit location
 * and should be replaced with verified coordinates where available.
 */
export const LAGOS_LGAS = [
  { name: 'Agege', code: 'AGE', inecCode: '24-01', referencePoint: { lat: 6.6180, lng: 3.3209 } },
  { name: 'Ajeromi-Ifelodun', code: 'AJE', inecCode: '24-02', referencePoint: { lat: 6.4553, lng: 3.3340 } },
  { name: 'Alimosho', code: 'ALI', inecCode: '24-03', referencePoint: { lat: 6.5870, lng: 3.2600 } },
  { name: 'Amuwo-Odofin', code: 'AMU', inecCode: '24-04', referencePoint: { lat: 6.4660, lng: 3.2830 } },
  { name: 'Apapa', code: 'APA', inecCode: '24-05', referencePoint: { lat: 6.4489, lng: 3.3590 } },
  { name: 'Badagry', code: 'BAD', inecCode: '24-06', referencePoint: { lat: 6.4316, lng: 2.8876 } },
  { name: 'Epe', code: 'EPE', inecCode: '24-07', referencePoint: { lat: 6.5841, lng: 3.9834 } },
  { name: 'Eti-Osa', code: 'ETI', inecCode: '24-08', referencePoint: { lat: 6.4500, lng: 3.5600 } },
  { name: 'Ibeju-Lekki', code: 'IBL', inecCode: '24-09', referencePoint: { lat: 6.4700, lng: 3.8800 } },
  { name: 'Ifako-Ijaiye', code: 'IFK', inecCode: '24-10', referencePoint: { lat: 6.6600, lng: 3.3200 } },
  { name: 'Ikeja', code: 'IKJ', inecCode: '24-11', referencePoint: { lat: 6.6018, lng: 3.3515 } },
  { name: 'Ikorodu', code: 'IKD', inecCode: '24-12', referencePoint: { lat: 6.6194, lng: 3.5105 } },
  { name: 'Kosofe', code: 'KOS', inecCode: '24-13', referencePoint: { lat: 6.5900, lng: 3.3900 } },
  { name: 'Lagos Island', code: 'LIS', inecCode: '24-14', referencePoint: { lat: 6.4541, lng: 3.3947 } },
  { name: 'Lagos Mainland', code: 'LMD', inecCode: '24-15', referencePoint: { lat: 6.5050, lng: 3.3800 } },
  { name: 'Mushin', code: 'MUS', inecCode: '24-16', referencePoint: { lat: 6.5273, lng: 3.3500 } },
  { name: 'Ojo', code: 'OJO', inecCode: '24-17', referencePoint: { lat: 6.4600, lng: 3.1800 } },
  { name: 'Oshodi-Isolo', code: 'OSH', inecCode: '24-18', referencePoint: { lat: 6.5355, lng: 3.3087 } },
  { name: 'Shomolu', code: 'SHO', inecCode: '24-19', referencePoint: { lat: 6.5392, lng: 3.3842 } },
  { name: 'Surulere', code: 'SUR', inecCode: '24-20', referencePoint: { lat: 6.4950, lng: 3.3550 } },
];
