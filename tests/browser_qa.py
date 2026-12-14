"""Run against a production Vite preview with Python Playwright and Chromium."""
import os
from playwright.sync_api import sync_playwright, expect

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
    for width, height in ((1920, 1080), (390, 844), (320, 700)):
        page = browser.new_page(viewport={"width": width, "height": height})
        errors, loaded = [], []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.on("console", lambda msg: errors.append(msg.text) if msg.type in ("error", "warning") else None)
        page.on("requestfailed", lambda request: errors.append(request.url))
        page.on("response", lambda response: errors.append(response.url) if response.status >= 400 else loaded.append(response.status))
        page.goto("http://127.0.0.1:4173/", wait_until="networkidle")
        expect(page.get_by_test_id("baseline")).to_have_text("$1,403.46")
        scenario = page.get_by_test_id("optimized")
        for name, total in (
            ("Right-size EC2", "$1,178.03"), ("Compute Savings Plan", "$1,257.69"),
            ("S3 gateway endpoint", "$1,327.43"), ("S3 Standard-IA lifecycle", "$1,372.36"),
            ("CloudFront for media", "$1,314.54"), ("RDS Reserved Instance", "$1,325.50"),
        ):
            switch = page.get_by_role("switch", name=name)
            switch.check()
            expect(scenario).to_have_text(total)
            switch.uncheck()
        page.get_by_role("button", name="Apply all optimizations").click()
        expect(scenario).to_have_text("$831.09")
        requests = page.get_by_label("Monthly API requests")
        requests.fill("0")
        expect(page.get_by_text("N/A", exact=True)).to_be_visible()
        requests.fill("")
        expect(page.get_by_text("N/A", exact=True)).to_be_visible()
        requests.fill("-100")
        expect(requests).to_have_value("0")
        requests.fill("100000000")
        expect(requests).to_have_value("100000000")
        egress = page.get_by_label("Viewer egress (TiB)")
        egress.fill("10000")
        assert page.evaluate("document.documentElement.scrollWidth === innerWidth")
        page.get_by_role("button", name="Reset baseline").click()
        expect(scenario).to_have_text("$1,403.46")
        expect(requests).to_have_value("15000000")
        assert not errors, errors
        assert len(loaded) >= 3, loaded
        duration = page.evaluate("performance.getEntriesByType('navigation')[0].duration")
        print(f"{width}x{height}: interactions, input boundaries, reset, layout width and console passed. Asset responses {loaded}. Local load {duration:.0f} ms.")
        page.close()
