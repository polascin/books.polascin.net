-- Replace a PDF returning HTTP 509 with the society's event announcement,
-- which gives the same program and still identifies the original attachment.
-- The DIA article remains the verified primary source. Its optional author
-- listing returned HTTP 403 and added no publication information.
SET NAMES utf8mb4;

SET @kns_title = 'Kontinuálna renálna nahrádzajúca terapia (KRNT, CRRT) pri AOP (AKI)';
SET @kns_old = 'https://www.nefro.sk/fileadmin/Nefro/Odborne_akcie/program_KNS_2013_marec.pdf';
SET @kns_event = 'https://www.nefro.sk/aktuality/detail-novinky/wkd-svetovy-den-obliciek-bratislava-14/';
SET @dia_profile = 'https://dia.hnonline.sk/dia/autor/zlatica-benova-24563';

-- DDL runs before the transaction. Preserve the original backup on reruns.
CREATE TABLE IF NOT EXISTS books_backup_beh57_source_links AS
SELECT *
FROM books
WHERE ((isbn = 'N/A' OR isbn IS NULL OR isbn = '')
       AND title = @kns_title AND url = @kns_old
       AND (web_url IS NULL OR web_url = '' OR web_url = CONCAT(@kns_event, '?tx_ttnews%5Bpointer%5D=12')))
   OR (isbn = 'DIA-2054968' AND web_url = @dia_profile);

START TRANSACTION;

UPDATE books
SET url = @kns_event, web_url = ''
WHERE (isbn = 'N/A' OR isbn IS NULL OR isbn = '')
  AND title = @kns_title
  AND url = @kns_old
  AND (web_url IS NULL OR web_url = '' OR web_url = CONCAT(@kns_event, '?tx_ttnews%5Bpointer%5D=12'));

UPDATE books
SET web_url = ''
WHERE isbn = 'DIA-2054968'
  AND web_url = @dia_profile;

COMMIT;

-- Rollback after confirming the links have not been independently changed:
-- START TRANSACTION;
-- UPDATE books AS b
-- JOIN books_backup_beh57_source_links AS s ON b.isbn <=> s.isbn AND b.title = s.title
-- SET b.url = s.url, b.web_url = s.web_url
-- WHERE b.title = @kns_title AND b.url = @kns_event AND b.web_url = '';
-- UPDATE books AS b
-- JOIN books_backup_beh57_source_links AS s ON b.isbn = s.isbn
-- SET b.web_url = s.web_url
-- WHERE b.isbn = 'DIA-2054968' AND b.web_url = '';
-- COMMIT;
