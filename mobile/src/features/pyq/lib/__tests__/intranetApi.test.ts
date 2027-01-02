import type { Subject } from '@/portal/types';
import {
  describeDownloadFailure,
  extractPdfBytes,
  extractPdfUrlFromHtml,
  extractWpUid,
  mergeSetCookies,
  parseCdmListing,
} from '../intranetApi';

jest.mock('@/features/google', () => ({ saveLocalToDownloadsOrShare: jest.fn() }));

const SAMPLE_FOLDER_HTML = `
<div id="dlg_cdm_file_list">
  <div class="sp_responsive_view_list">
    <div class="sp-cdm-r-folder" onclick="sp_cdm_load_project()">
      <a href="javascript:sp_cdm_load_project()">&laquo; Go Back</a>
    </div>
    <div class="sp-cdm-r-folder">
      <div class="sp-cdm-r-folder-title" onclick="sp_cdm_load_project(154)">
        <strong>Apr 2024</strong>
      </div>
    </div>
    <div class="sp-cdm-r-folder">
      <div class="sp-cdm-r-folder-title" onclick="sp_cdm_load_project(227)">
        <strong>Dec 2025</strong>
      </div>
    </div>
    <div class="sp-cdm-r-folder">
      <div class="sp-cdm-r-folder-title" onclick="sp_cdm_load_project(289)">
        <strong>May 2026</strong>
      </div>
    </div>
    <div class="sp-cdm-r-folder">
      <div class="sp-cdm-r-folder-title" onclick="sp_cdm_load_project(160)">
        <strong>June 2023</strong>
      </div>
    </div>
  </div>
</div>
`;

const SAMPLE_FILE_HTML = `
<div id="dlg_cdm_file_list">
  <div class="sp_responsive_view_list">
    <div class="sp-cdm-r-folder" onclick="sp_cdm_load_project()">
      <a href="javascript:sp_cdm_load_project()">&laquo;Go Back</a>
    </div>
    <div class="sp-cdm-r-file">
      <div class="sp-cdm-r-file-image">
        <a href="https://intranet.srmap.edu.in/wp-admin/admin-ajax.php?cdm-download-file-id=ODA5NHwyMDI2LTA1LTI1IDE5OjE3OjQ4fHBoLmQtcmVndWxhci1hbWwtNTA2LWRlZXAtbGVhcm5pbmctbWV0aG9kb2xvZ2llcy1hbmQtdGVjaG5pcXVlcy1lbmQtdGVybS1leGFtaW5hdGlvbi1tYXktMjAyNi5wZGY=" target="_blank">img</a>
      </div>
      <div class="sp-cdm-r-file-file">
        <div class="sp-cdm-r-file-file-inside">
          <strong>Ph.D-Regular-AML 506-DEEP LEARNING METHODOLOGIES AND TECHNIQUES - End Term Examination, May 2026.PDF </strong>
          <br>
          <span class="sp-cdm-r-file-date"> Modified on May 25th 2026 7:17 PM</span>
          <span class="sp-cdm-r-file-size">2.56MB</span>
          <span class="sp-cdm-r-file-cat"></span>
        </div>
        <div class="sp-cdm-r-file-toolbox">
          <a href="#" class="doc-preview-item-standalone" data-parent="8094" data-id="8094">Preview</a>
        </div>
      </div>
    </div>
  </div>
</div>
`;

describe('SRMAP Intranet SP CDM parser', () => {
  it('merges multiple Set-Cookie headers safely with commas in Expires', () => {
    const jar = mergeSetCookies(
      {},
      'wordpress_test_cookie=WP%20Cookie%20check; Expires=Wed, 11 Jan 2027 05:00:00 GMT; Path=/; Secure, pid=300; Path=/'
    );
    expect(jar.wordpress_test_cookie).toBe('WP%20Cookie%20check');
    expect(jar.pid).toBe('300');
  });

  it('extracts WP uid and parses folders sorted newest exam first without Go Back', () => {
    expect(extractWpUid('sp_cdm_premium_public_file_list({ uid: "11608", pid: 79 })')).toBe('11608');
    const listing = parseCdmListing(79, SAMPLE_FOLDER_HTML);
    expect(listing.folders.map(f => f.name)).toEqual([
      'May 2026',
      'Dec 2025',
      'Apr 2024',
      'June 2023',
    ]);
    expect(listing.folders.map(f => f.pid)).toEqual([289, 227, 154, 160]);
  });

  it('parses PDF rows with fileId, code, End Term badge, variant, date, size, and My Sem match', () => {
    const subjects: Subject[] = [
      { code: 'AML 506', name: 'Deep Learning Methodologies', ltp: '3-0-0', credit: '3', semester: '5', faculty: 'Dr. X', classrooms: 'C-101' },
    ];
    const listing = parseCdmListing(289, SAMPLE_FILE_HTML, subjects);
    expect(listing.files).toHaveLength(1);
    const f = listing.files[0];
    expect(f.fileId).toBe('8094');
    expect(f.code).toBe('AML 506');
    expect(f.examType).toBe('End Term');
    expect(f.variant).toBe('Ph.D');
    expect(f.dateLabel).toBe('May 25th 2026 7:17 PM');
    expect(f.sizeLabel).toBe('2.56MB');
    expect(f.matchedCurrentSem).toBe(true);
    expect(f.downloadUrl).toContain('cdm-download-file-id=');
  });

  it('strips leading BOM/whitespace before %PDF- and rejects non-PDF buffers', () => {
    const prefix = [0xef, 0xbb, 0xbf, 0x0d, 0x0a, 0x20];
    const header = Array.from('%PDF-1.7\n').map(c => c.charCodeAt(0));
    const body = new Array(200).fill(0x20);
    const bytes = new Uint8Array([...prefix, ...header, ...body]);
    const pdf = extractPdfBytes(bytes);
    expect(pdf).not.toBeNull();
    expect(String.fromCharCode(...Array.from(pdf!.slice(0, 8)))).toBe('%PDF-1.7');
    expect(extractPdfBytes(new Uint8Array(Array.from('<html>Error</html>').map(c => c.charCodeAt(0))))).toBeNull();
  });

  it('extracts same-origin PDF URLs from JS redirects, meta refresh, JSON, and viewer embeds', () => {
    const pdfUrl = 'https://intranet.srmap.edu.in/wp-content/uploads/sp-cdm/320/exam.pdf';
    expect(extractPdfUrlFromHtml(`<script>window.location='${pdfUrl}'</script>`)).toBe(pdfUrl);
    expect(extractPdfUrlFromHtml(`<meta http-equiv="refresh" content="0;url=${pdfUrl}">`)).toBe(pdfUrl);
    expect(extractPdfUrlFromHtml(`{"file":"${pdfUrl.replace(/\//g, '\\/')}"}`)).toBe(pdfUrl);
    expect(extractPdfUrlFromHtml(`<iframe src="https://docs.google.com/gview?embedded=true&url=${encodeURIComponent(pdfUrl)}"></iframe>`)).toBe(pdfUrl);
    expect(extractPdfUrlFromHtml(`<script>window.location='https://evil.example.com/a.pdf'</script>`)).toBeNull();
  });

  it('formats concise diagnostic failure text without leaking token values', () => {
    const msg = describeDownloadFailure(200, 'text/html; charset=UTF-8', null, '<p>Denied nonce=secret123</p>');
    expect(msg).toContain('HTTP 200');
    expect(msg).toContain('text/html');
    expect(msg).toContain('Denied');
    expect(msg).not.toContain('secret123');
  });
});
