-- CreateIndex
CREATE INDEX "vacancies_slug_idx" ON "vacancies"("slug");

-- CreateIndex
CREATE INDEX "posts_is_notice_is_flash_alert_idx" ON "posts"("is_notice", "is_flash_alert");
