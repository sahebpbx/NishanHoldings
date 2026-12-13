-- Slips can now also be read by OCR in the browser
alter table load_documents drop constraint load_documents_reading_source_check;
alter table load_documents add constraint load_documents_reading_source_check
  check (reading_source in ('live','sample','ocr','manual'));
