<?php

return [
    'categories' => [
        'immediate_danger' => 'Someone is in danger now',
        'sexual_abuse' => 'Sexual harassment or abuse',
        'child_safety' => 'A child is at risk',
        'threat_violence' => 'Threats or violence',
        'harassment' => 'Harassment or bullying',
        'misconduct' => 'Misconduct by a leader, staff member or volunteer',
        'fraud_money' => 'Money, bribery or fraud',
        'data_privacy' => 'Misuse of personal data',
        'other' => 'Something else',
    ],
    // Severity from category; "immediate danger" ticked always means critical.
    'critical' => ['immediate_danger', 'sexual_abuse', 'child_safety', 'threat_violence'],
    'high' => ['harassment', 'misconduct', 'fraud_money', 'data_privacy'],
    // Response timers (SG-1)
    'due_minutes' => ['critical' => 60, 'high' => 24 * 60, 'low' => 72 * 60],
    // Only the National Safeguarding Lead may see these (never state focal points).
    'lead_only' => ['sexual_abuse', 'child_safety'],
    'statuses' => ['new', 'triaged', 'investigating', 'escalated', 'resolved', 'closed'],
    // Monitored inbox that receives every safeguarding alert (reference only) in addition to the National Leads, so an
    // alert is never lost before a lead is assigned. Set it before launch.
    'alert_email' => env('SAFEGUARDING_ALERT_EMAIL'),
];
