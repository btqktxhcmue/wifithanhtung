# **App Name**: WiFiLink Manager

## Core Features:

- Public Plan Showcase: A public-facing page to elegantly display various Wi-Fi hotspot access plans, pricing, and benefits, built with Next.js 16+ for optimal performance.
- Self-Service User Signup: Allow new users to choose a plan and securely register for a hotspot account directly from the website, with temporary user data storage if needed before payment.
- Dynamic VietQR Payment & Verification: Generate unique VietQR payment codes for selected plans, integrated with payment gateways to automatically verify transaction completion for immediate account provisioning.
- Automated MikroTik Account Provisioning: Upon confirmed VietQR payment, automatically create and activate the new user's Wi-Fi access account on the configured MikroTik router.
- Firebase Admin Authentication: Secure the administration panel with robust user authentication using Firebase, providing authorized managers with access to settings and tools.
- MikroTik API Configuration Manager: An administrative interface for securely storing and managing MikroTik API connection details, ensuring the application can communicate with router devices.
- AI-Powered RouterOS Assistant tool: An administrative tool utilizing generative AI to suggest and create optimized MikroTik RouterOS command snippets for common or advanced configurations based on natural language queries.

## Style Guidelines:

- Color palette: A dark theme to evoke a sense of modern professionalism and technical sophistication. Primary color is a vibrant blue (#759EF0) representing connectivity and clarity. Background color is a desaturated, very dark blue-grey (#21242C) for a sleek and focus-oriented base. Accent color is a lively cyan (#0DCCF2), drawing attention to interactive elements and calls to action, creating visual interest while maintaining an analogous harmony.
- Body and headline font: 'Inter' (sans-serif) for its modern, clear, and objective aesthetic, ensuring high readability across both public information and detailed admin configurations. Code font: 'Source Code Pro' (monospace) will be used for any MikroTik RouterOS command snippets or technical code displays to enhance clarity and formatting.
- Utilize modern, clean line icons that convey networking, payment, and user management concepts, ensuring a consistent visual language that is easily understood. Employ SVG icons for crispness and scalability across devices.
- The layout will feature a clean, minimalist design emphasizing content and ease of use. Both public and administrative sections will be fully responsive, ensuring optimal display on various screen sizes. The admin panel will incorporate an intuitive sidebar navigation for quick access to different management functions.
- Incorporate subtle and smooth transitions for navigation elements, form submissions, and data updates. Implement distinct loader animations for processes like payment verification and MikroTik account provisioning, providing clear feedback to users about ongoing operations.