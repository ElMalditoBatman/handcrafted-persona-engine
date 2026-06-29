#!/data/data/com.termux/files/usr/bin/bash
# Place this file in ~/.termux/boot/phone_server.sh
# Requires the "Termux:Boot" app to auto-start on device reboot.
#
# Install: pkg install termux-boot  (or install Termux:Boot from F-Droid)
# Then copy: cp termux_boot.sh ~/.termux/boot/phone_server.sh

# Give the network a moment to come up
sleep 10

# Keep the CPU awake while the server is running
termux-wake-lock

# Start the server; log output to a rolling file
python ~/phone_server.py 8765 >> ~/phone_server.log 2>&1
