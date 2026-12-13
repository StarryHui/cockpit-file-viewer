import React from "react";
import { Tooltip, TooltipProps } from "@patternfly/react-core";

/**
 * Responsive, non-blocking tooltip for horizontal toolbars.
 * - Defaults to `bottom` so it never overlaps adjacent sibling buttons.
 * - Zero exit/animation delay for crisp left-right hovering across icon buttons.
 * - Combined with `.cfv-tooltip { pointer-events: none }` so it never traps mouse hover or blocks clicks.
 */
export const FastTooltip: React.FC<TooltipProps> = ({
    position = "bottom",
    entryDelay = 120,
    exitDelay = 0,
    animationDuration = 0,
    trigger = "mouseenter focus",
    className,
    ...rest
}) => (
    <Tooltip
        position={position}
        entryDelay={entryDelay}
        exitDelay={exitDelay}
        animationDuration={animationDuration}
        trigger={trigger}
        className={className ? `cfv-tooltip ${className}` : "cfv-tooltip"}
        {...rest}
    />
);
