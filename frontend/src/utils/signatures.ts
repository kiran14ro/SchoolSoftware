import type { SignatureDesignation } from '../api';

export type SignatureDesignationKey = SignatureDesignation;

const FIELD_MAP: Record<SignatureDesignation, { image: string; name: string }> = {
  principal: { image: 'principal_signature', name: 'principal_name' },
  vice_principal: { image: 'vice_principal_signature', name: 'vice_principal_name' },
  accountant: { image: 'accountant_signature', name: 'accountant_name' },
};

export function resolveMediaUrl(url?: string | null): string | null {
  if (!url) return null;
  if (url.startsWith('http')) return url;
  return `${window.location.origin}${url.startsWith('/') ? '' : '/'}${url}`;
}

export function signatureImage(school: any, designation: SignatureDesignation): string | null {
  return resolveMediaUrl(school?.[FIELD_MAP[designation].image]);
}

export function signatureName(school: any, designation: SignatureDesignation): string | null {
  return school?.[FIELD_MAP[designation].name] || null;
}

export interface SignatureHtmlOptions {
  blockClass?: string;
  lineClass?: string;
  nameClass?: string;
  imgClass?: string;
  lineHeight?: number;
  imgHeight?: number;
  labelStyle?: string;
  nameStyle?: string;
  lineStyle?: string;
}

export function buildSignatureHtml(
  school: any,
  designation: SignatureDesignation,
  label: string,
  opts: SignatureHtmlOptions = {},
): string {
  const src = signatureImage(school, designation);
  const name = signatureName(school, designation);
  const blockClass = opts.blockClass || 'sig-block';
  const lineClass = opts.lineClass || 'sig-line';
  const nameClass = opts.nameClass || 'sig-name';
  const imgClass = opts.imgClass || 'sig-img';
  const labelStyle = opts.labelStyle ? ` style="${opts.labelStyle}"` : '';
  const nameStyle = opts.nameStyle ? ` style="${opts.nameStyle}"` : '';

  if (src) {
    const imgStyle = `height:${opts.imgHeight || 34}px;max-width:130px;object-fit:contain;display:block;margin:0 auto;`;
    const nameLine = name
      ? `<div class="${nameClass}"${nameStyle}><span>${name}</span><br/><span${labelStyle}>${label}</span></div>`
      : `<div class="${nameClass}"${nameStyle}>${label}</div>`;
    return `<div class="${blockClass}"><img src="${src}" class="${imgClass}" style="${imgStyle}" alt="${label}" />${nameLine}</div>`;
  }

  const lineStyle = opts.lineHeight ? ` style="height:${opts.lineHeight}px"` : opts.lineStyle ? ` style="${opts.lineStyle}"` : '';
  const nameLine = name
    ? `<div class="${nameClass}"${nameStyle}><span>${name}</span><br/><span${labelStyle}>${label}</span></div>`
    : `<div class="${nameClass}"${nameStyle}>${label}</div>`;
  return `<div class="${blockClass}"><div class="${lineClass}"${lineStyle}></div>${nameLine}</div>`;
}
