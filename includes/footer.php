<?php
// includes/footer.php
?>
</main>

<footer class="bg-slate-900 text-slate-400 py-8 text-center mt-auto border-t-4 border-slate-800" role="contentinfo">
    <div class="container mx-auto px-4">
        <p class="font-cinzel text-sm tracking-widest mb-2"><span lang="la">EX BIBLIOTHECA</span> Dr. Lubomiri Polascini</p>
        <div class="flex flex-wrap justify-center items-center gap-4 text-xs mt-4 mb-2">
            <a href="/privacy" class="inline-flex min-h-[2.75rem] items-center hover:text-white transition-colors underline"<?php echo ($currentScript ?? '') === 'privacy.php' ? ' aria-current="page"' : ''; ?>>Privacy Policy</a>
            <span>&bull;</span>
            <a href="/terms" class="inline-flex min-h-[2.75rem] items-center hover:text-white transition-colors underline"<?php echo ($currentScript ?? '') === 'terms.php' ? ' aria-current="page"' : ''; ?>>Terms of Use</a>
            <span>&bull;</span>
            <a href="/privacy#legal-disclaimer" class="inline-flex min-h-[2.75rem] items-center hover:text-white transition-colors underline">Disclaimer</a>
            <span>&bull;</span>
            <span>&copy; 1971-<?php echo date('Y'); ?> MUDr. Ľubomír Polaščín. All rights reserved.</span>
        </div>
        <p class="text-xs mt-2">Site operator: MUDr. Ľubomír Polaščín &middot; IČO: 57646856 &middot; <a href="mailto:lubomir@polascin.net"
                class="hover:text-white transition-colors underline">lubomir@polascin.net</a></p>
    </div>
</footer>

<script src="<?php echo assetUrl('assets/js/clarity-consent.js'); ?>" data-project="z6sxbeabon" data-css="<?php echo assetUrl('assets/js/clarity-consent.css'); ?>" data-paths="/,/index.php,/catalog,/catalog.php,/about,/about.php,/privacy,/privacy.php,/terms,/terms.php" data-privacy="/privacy"<?php echo ($currentScript ?? '') === 'privacy.php' ? ' data-prompt="manual"' : ''; ?>></script>

<!-- Custom Scripts -->
<script src="<?php echo assetUrl('assets/js/script.js'); ?>"></script>
</body>

</html>
