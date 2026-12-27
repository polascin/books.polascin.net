-- Align FD-40671 with the original journal PDF and the publisher's access page.
SET NAMES utf8mb4;

SET @old_description = 'Odborný recenzovaný článok v časopise Forum diabetologicum (vydavateľ Facta Medica), roč. 1, č. 1 (2012), s. 24-31; print ISSN 1805-3807, online ISSN 1805-9279. Autori podľa katalogizačného záznamu UK Bratislava (ref. číslo vtls000259231): Silvester Krčméry, Ľubomír Polaščín, Rastislav Tahotný, Zuzana Gábrišová, Klára Soláriková; online výpis na proLékaře.cz uvádza prvých štyroch. Článok rozoberá novšie aspekty antihypertenzívnej liečby u pacientov s diabetickou nefropatiou: konzistentnú metabolickú kontrolu a kontrolu krvného tlaku, blokádu RAAS (ACE inhibítory, sartany), kombinovanú liečbu a novšie skupiny antihypertenzív, s cieľom spomaliť progresiu ochorenia obličiek a znížiť kardiovaskulárne riziko. Online plný text je prístupný len registrovaným zdravotníckym pracovníkom (proLékaře.cz, článok č. 40671).';
SET @new_description = 'Odborný recenzovaný článok v časopise Forum diabetologicum (vydavateľ Facta Medica), roč. 1, č. 1 (2012), s. 24-31; print ISSN 1805-3807, online ISSN 1805-9279. Autori podľa katalogizačného záznamu UK Bratislava (ref. číslo vtls000259231): Silvester Krčméry, Ľubomír Polaščín, Rastislav Tahotný, Zuzana Gábrišová, Klára Soláriková. Článok rozoberá novšie aspekty antihypertenzívnej liečby u pacientov s diabetickou nefropatiou: konzistentnú metabolickú kontrolu a kontrolu krvného tlaku, blokádu RAAS (ACE inhibítory, sartany), kombinovanú liečbu a novšie skupiny antihypertenzív, s cieľom spomaliť progresiu ochorenia obličiek a znížiť kardiovaskulárne riziko. Portál proLékaře.cz pri otvorení článku č. 40671 vyžaduje potvrdenie, že návštevník je zdravotnícky pracovník.';

-- This DDL must precede the transaction. Preserve the first backup on reruns.
CREATE TABLE IF NOT EXISTS books_backup_20261214_fd_access AS
SELECT * FROM books
WHERE isbn = 'FD-40671' AND BINARY description = BINARY @old_description;

START TRANSACTION;

UPDATE books
SET description = @new_description
WHERE isbn = 'FD-40671' AND BINARY description = BINARY @old_description;

COMMIT;

-- Rollback after confirming that the touched row has not changed independently:
-- START TRANSACTION;
-- UPDATE books AS b
-- JOIN books_backup_20261214_fd_access AS s ON b.isbn = s.isbn
-- SET b.description = s.description
-- WHERE b.isbn = 'FD-40671' AND BINARY b.description = BINARY @new_description;
-- COMMIT;
