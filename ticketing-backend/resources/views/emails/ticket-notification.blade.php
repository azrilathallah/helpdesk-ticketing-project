<!DOCTYPE html>
<html lang="en">

<head>
    <meta charset="utf-8">
    <title>{{ $subjectLine }}</title>
</head>

<body style="margin:0;padding:0;background-color:#f4f4f4;font-family:Arial,Helvetica,sans-serif;">
    <table width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f4f4f4">
        <tbody>
            <tr>
                <td align="center" style="padding:30px 15px;">

                    <table width="600" cellpadding="0" cellspacing="0" border="0" bgcolor="#ffffff" style="border-radius:8px;overflow:hidden;">

                        <!-- Header -->
                        <tbody>
                            <tr>
                                <td style="background-color:#0b5394;padding:20px;">
                                    <h2 style="margin:0;color:#ffffff;font-size:18px;">
                                        {{ $subjectLine }}
                                    </h2>
                                </td>
                            </tr>

                            @if($isOverrideActive)
                            <tr>
                                <td style="background-color:#fef3c7;border-bottom:1px solid #fcd34d;padding:12px 30px;color:#92400e;font-size:12px;">
                                    <strong>[TEST MODE]</strong> This email was redirected to
                                    <strong>{{ implode(', ', $actualRecipients) }}</strong>.<br>
                                    <strong>Intended Recipient ({{ $intendedRoleLabel }}):</strong>
                                    {{ !empty($intendedRecipients) ? implode(', ', $intendedRecipients) : 'Not found' }}
                                </td>
                            </tr>
                            @endif

                            <!-- Body -->
                            <tr>
                                <td style="padding:30px;color:#333333;font-size:14px;line-height:1.7;">

                                    <p>
                                        Dear Mr/Mrs
                                        <strong>{{ $recipientName }}</strong>.
                                    </p>

                                    <p>
                                        {{ $introMessage }}<br>
                                        Please sign in to {{ $appName }} application or <span><a href="{{ $actionUrl }}">Click Here</a></span> to open the {{ $actionPageLabel }}.
                                    </p>

                                    <h3 style="margin-top:25px;color:#744700;font-size:15px;">
                                        Request Details
                                    </h3>

                                    <table width="100%" cellpadding="6" cellspacing="0" border="0" style="font-size:14px;">
                                        <tbody>
                                            <tr>
                                                <td width="180"><strong>Request Number</strong></td>
                                                <td>: {{ $submission->number }}</td>
                                            </tr>
                                            <tr>
                                                <td><strong>Form Type</strong></td>
                                                <td>: {{ $submission->form_type }}</td>
                                            </tr>
                                            <tr>
                                                <td><strong>Requestor</strong></td>
                                                <td>: {{ $submission->requestor?->name ?? '-' }}@if($submission->requestor?->nik) ({{ $submission->requestor->nik }})@endif</td>
                                            </tr>
                                            <tr>
                                                <td><strong>Division</strong></td>
                                                <td>: {{ $submission->requestor?->division ?: '-' }}</td>
                                            </tr>
                                            <tr>
                                                <td><strong>Status</strong></td>
                                                <td>: {{ $statusLabel }}</td>
                                            </tr>
                                            @if($notes)
                                            <tr>
                                                <td style="vertical-align:top;"><strong>Notes</strong></td>
                                                <td style="white-space:pre-line;">: {{ $notes }}</td>
                                            </tr>
                                            @endif
                                        </tbody>
                                    </table>
                                    <br>

                                    <p>
                                        For any questions or system issues, please contact IT-SAP team.
                                    </p>

                                    <p>
                                        <br>
                                        Thanks and Regards,<br>
                                        <br>
                                        <strong>HELPDESK</strong>
                                    </p>

                                </td>
                            </tr>

                            <!-- Footer -->
                            <tr>
                                <td style="background:#f0f0f0;padding:12px;text-align:center;font-size:12px;color:#777;">
                                    *** This is an auto-generated email from {{ $appName }}. Please do not reply. ***<br>
                                    <br>
                                    Copyright &copy; {{ date('Y') }} PT. Infrastruktur Bisnis Sejahtera. All rights reserved.
                                </td>
                            </tr>

                        </tbody>
                    </table>

                </td>
            </tr>
        </tbody>
    </table>
</body>

</html>
