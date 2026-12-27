<?php
require_once __DIR__ . '/includes/functions.php';

$pageTitle = 'About Lubomir Polascin | Nephrologist, Writer, and Programmer';
$pageDescription = 'Learn about Lubomir Polascin, a nephrologist, writer, translator, and programmer whose work spans medicine, nephrology, fiction, and digital projects.';
$pageCanonical = buildAbsoluteUrl('about.php');
$pageType = 'website';
$pageImage = getDefaultSeoImage();
$pageStructuredData = [
    '@context' => 'https://schema.org',
    '@type' => 'Person',
    'name' => 'Lubomir Polascin',
    'alternateName' => 'Walter Kyo Csoelle',
    'url' => buildAbsoluteUrl('about.php'),
    'image' => getDefaultSeoImage(),
    'jobTitle' => 'Nephrologist, Writer, Programmer',
    'sameAs' => [
        'https://polascin.net',
        'https://polascin.com',
        'https://www.amazon.com/stores/author/B07PN436VJ',
        'https://www.amazon.com/stores/Walter-Kyo-Csoelle/author/B0G2TCCJZZ?ref=ap_rdr&shoppingPortalEnabled=true&ccs_id=e50f368a-c83e-4954-a78a-3e10129c8254',
        'https://nephrosite.polascin.net/',
    ],
    'knowsAbout' => [
        'Nephrology',
        'Internal medicine',
        'Dialysis',
        'Medical writing',
        'Literary fiction',
        'Programming',
    ],
    'description' => $pageDescription,
];

// Include common header
include __DIR__ . '/includes/header.php';
?>

<!-- ABOUT SECTION -->
<section id="about" class="w-full max-w-5xl mx-auto px-4 py-16" aria-labelledby="about-heading">
    
    <div class="mb-12 pb-4 border-b border-gray-300 text-center">
        <h1 id="about-heading" lang="la" class="font-cinzel text-3xl font-bold tracking-wider text-slate-800">De Auctore</h1>
        <p class="font-playfair italic text-slate-600 mt-2">Dr. Lubomir Polascin (Walter Kyo Csoelle)</p>
    </div>

    <div class="paper-texture p-8 md:p-12 rounded-lg shadow-md border border-slate-300">
        <div class="grid grid-cols-1 md:grid-cols-3 gap-8 items-start">
            
            <div class="md:col-span-1 text-center md:text-left">
                <div class="w-48 h-48 mx-auto md:mx-0 bg-slate-200 rounded-full border-4 border-slate-800 overflow-hidden mb-6 flex items-center justify-center">
                    <img src="<?php echo assetUrl('assets/images/author.png'); ?>" alt="Portrait of Dr. Lubomir Polascin" width="192" height="192" loading="lazy" decoding="async" class="w-full h-full object-cover">
                </div>
                <h3 class="font-cinzel text-xl font-bold text-slate-800">Lubomir Polascin</h3>
                <p class="font-playfair text-slate-600 italic mb-4">Nephrologist, Writer & Programmer</p>
                
                <div class="space-y-2 text-sm text-slate-700">
                    <a href="https://polascin.net" target="_blank" rel="noopener noreferrer" class="flex min-h-[2.75rem] items-center gap-2 hover:text-slate-900 transition-colors underline" aria-label="polascin.net (opens in a new tab)"><span aria-hidden="true">🌐</span> polascin.net</a>
                    <a href="https://polascin.com" target="_blank" rel="noopener noreferrer" class="flex min-h-[2.75rem] items-center gap-2 hover:text-slate-900 transition-colors underline" aria-label="polascin.com (opens in a new tab)"><span aria-hidden="true">🌐</span> polascin.com</a>
                </div>
            </div>

            <div class="md:col-span-2 space-y-6 text-slate-700 leading-relaxed text-justify">
                <p>
                    My work rests at the intersection of medicine, storytelling, and technology. I have specialized in nephrology since 1995, focusing on dialysis and renal therapies. Clinical practice has sharpened my precision and judgment. As a writer, I explore the human condition through fiction and non-fiction. As a self-taught programmer, I use technology to solve complex problems that connect clinical practice with digital tools.
                </p>
                <p>
                    I was born in Czechoslovakia in 1971 and raised in Kyjov. My Ruthenian roots deeply inform my worldview. My passions span reading, travel, philosophy, and poetry. Over the years, I have served as head physician at dialysis centers, lectured extensively, and engaged deeply in English-Slovak medical translations and software localization.
                </p>
                <p>
                    <strong>Literary Works:</strong> I have authored multiple books available on Amazon, writing under both my real name and my pen name, <em>Walter Kyo Csoelle</em>. Notable works include the medical non-fiction "Blood Purification" (2019), and contemporary fiction exploring the edge of life, such as "Pulse Of The Body: A Novel of Medicine, Humanity, and the Edge of Life" and "Vital Algorithm".
                </p>
                <div class="pt-4 border-t border-gray-300/50 flex flex-wrap gap-4 justify-center md:justify-start">
                    <a href="https://www.amazon.com/stores/author/B07PN436VJ" target="_blank" rel="noopener noreferrer" class="inline-flex max-w-full min-h-[2.75rem] items-center justify-center px-6 py-2 bg-slate-800 text-paper font-cinzel text-sm tracking-widest hover:bg-slate-700 transition shadow text-center" aria-label="Amazon author page (opens in a new tab)">Amazon Author Page</a>
                    <a href="https://www.amazon.com/stores/Walter-Kyo-Csoelle/author/B0G2TCCJZZ?ref=ap_rdr&amp;shoppingPortalEnabled=true&amp;ccs_id=e50f368a-c83e-4954-a78a-3e10129c8254" target="_blank" rel="noopener noreferrer" class="inline-flex max-w-full min-h-[2.75rem] items-center justify-center px-6 py-2 bg-slate-800 text-paper font-cinzel text-sm tracking-widest hover:bg-slate-700 transition shadow text-center" aria-label="Walter Kyo Csoelle Amazon page (opens in a new tab)">Walter Kyo Csoelle Page</a>
                    <a href="https://nephrosite.polascin.net/" target="_blank" rel="noopener noreferrer" class="inline-flex max-w-full min-h-[2.75rem] items-center justify-center px-6 py-2 border border-slate-800 text-slate-800 font-cinzel text-sm tracking-widest hover:bg-slate-100 transition shadow-sm text-center" aria-label="Nephrology projects (opens in a new tab)">Nephrology Projects</a>
                </div>
            </div>

        </div>
    </div>
</section>

<?php
// Include common footer
include __DIR__ . '/includes/footer.php';
?>
