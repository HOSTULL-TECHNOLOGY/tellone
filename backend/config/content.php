<?php

/** Content & media: article categories and the publishing stages used by the National Command Centre. */
return [
    'article_categories' => [
        'news' => 'News',
        'explainers' => 'Explainers',
        'transparency' => 'Transparency',
        'the-message' => 'The Message',
        'projects' => 'Projects',
        'voter-information' => 'Voter information',
        'safety-and-trust' => 'Safety and trust',
    ],
    'article_statuses' => ['draft', 'review', 'published', 'archived'],
    'event_statuses' => ['draft', 'review', 'published', 'cancelled'],
    // Byline when none is given
    'default_author' => 'TBH One Editorial Desk',
    // Starter drafts the National team can import (as drafts) from the dashboard
    'starter_articles' => resource_path('content/starter-articles.json'),
];
