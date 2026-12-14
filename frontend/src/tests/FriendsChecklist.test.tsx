import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi} from 'vitest';
import type { CalendarFriend } from '../api files/friendsApi';

import FriendsChecklist from '../components/FriendsChecklist';

const friends: CalendarFriend[] = [
    {id:'1', name: 'Emma', color:'yellow', level: 'close', borderColor: 'darkyellow'},
    {id:'2', name: 'Jenny', color:'red', level: 'professional', borderColor: 'darkred'},
    {id:'3', name: 'Ryan', color:'blue',level: 'close', borderColor: 'darkblue' },
    {id:'4', name: 'Ashley', color:'purple', level: 'close', borderColor: 'darkpurple'} ,

]; 
describe('FriendsChecklist', ()=>{
    it('displays all friends', ()=>{
        render(<FriendsChecklist
                    friends={friends}
                    onSelectionChange={vi.fn()}
                    />
        );
        expect(screen.getByLabelText('Emma')).toBeInTheDocument();
        expect(screen.getByLabelText('Jenny')).toBeInTheDocument();
        expect(screen.getByLabelText('Ryan')).toBeInTheDocument();
        expect(screen.getByLabelText('Ashley')).toBeInTheDocument();
    });
    it('selects a friend when clicked', ()=>{
        const onSelectionChange = vi.fn();
        render(<FriendsChecklist
                    friends={friends}
                    onSelectionChange={onSelectionChange}
                    />
        );
        fireEvent.click(screen.getByLabelText('Emma'));
        expect(screen.getByLabelText('Emma')).toBeChecked();
        expect(onSelectionChange).toHaveBeenLastCalledWith(['1']);
        
    });
    it('selects multiple friends when clicked', ()=>{
        const onSelectionChange = vi.fn();
        render(<FriendsChecklist
                    friends={friends}
                    onSelectionChange={onSelectionChange}
                    />
        );
        fireEvent.click(screen.getByLabelText('Emma'));
        fireEvent.click(screen.getByLabelText('Ryan'));
        expect(screen.getByLabelText('Emma')).toBeChecked();
        expect(screen.getByLabelText('Ryan')).toBeChecked();
        expect(onSelectionChange).toHaveBeenLastCalledWith(['1', '3']);

        
    });
    it('selects no friends initially', ()=>{
        const onSelectionChange = vi.fn();
        render(<FriendsChecklist
                    friends={friends}
                    onSelectionChange={onSelectionChange}
                    />
        );
        expect(screen.getByLabelText('Emma')).not.toBeChecked();
        expect(screen.getByLabelText('Jenny')).not.toBeChecked();
        expect(screen.getByLabelText('Ryan')).not.toBeChecked();
        expect(screen.getByLabelText('Ashley')).not.toBeChecked();


        
    });
    it('deselected a friend when unclicked', ()=>{
        const onSelectionChange = vi.fn();
        render(<FriendsChecklist
                    friends={friends}
                    onSelectionChange={onSelectionChange}
                    />
        );
        const friend1 = screen.getByLabelText('Jenny');
        fireEvent.click(friend1)
        fireEvent.click(friend1)
      
        expect(friend1).not.toBeChecked();
        expect(onSelectionChange).toHaveBeenLastCalledWith([]);

        
    });
    it('deselects multiple friends when unclicked', ()=>{
        const onSelectionChange = vi.fn();
        render(<FriendsChecklist
                    friends={friends}
                    onSelectionChange={onSelectionChange}
                    />
        );
        const friend1 = screen.getByLabelText('Jenny');
        const friend2 = screen.getByLabelText('Ashley');
        fireEvent.click(friend1)
        fireEvent.click(friend1)
        fireEvent.click(friend2)
        fireEvent.click(friend2)
      
        expect(friend1).not.toBeChecked();
        expect(friend2).not.toBeChecked();
        expect(onSelectionChange).toHaveBeenLastCalledWith([]);

        
    });
    it('Deselects the unclicked friends, and keeps the clicked friends', ()=>{
        const onSelectionChange = vi.fn();
        render(<FriendsChecklist
                    friends={friends}
                    onSelectionChange={onSelectionChange}
                    />
        );
        const friend1 = screen.getByLabelText('Jenny');
        const friend2 = screen.getByLabelText('Ashley');
        const friend3 = screen.getByLabelText('Ryan');
        const friend4 = screen.getByLabelText('Emma');
        fireEvent.click(friend1)
        fireEvent.click(friend1)
        fireEvent.click(friend2)
        fireEvent.click(friend3)
        fireEvent.click(friend4)
        fireEvent.click(friend4)
        
      
        expect(friend1).not.toBeChecked();
        expect(friend4).not.toBeChecked();
        expect(friend2).toBeChecked();
        expect(friend3).toBeChecked();
        expect(onSelectionChange).toHaveBeenLastCalledWith(['4', '3']);

    });
    it('shows a message if there are no friends', ()=>{
        const onSelectionChange = vi.fn();
        render(<FriendsChecklist
                    friends={[]}
                    onSelectionChange={onSelectionChange}
                    />
        );
    
        expect(screen.getByText('No friends yet')).toBeInTheDocument();

        
    });
    it('select all friends', ()=>{
        const onSelectionChange = vi.fn();
        render(<FriendsChecklist
                    friends={friends}
                    onSelectionChange={onSelectionChange}
                    />
        );
        const friend1 = screen.getByLabelText('Emma');
        const friend2 = screen.getByLabelText('Jenny');
        const friend3 = screen.getByLabelText('Ryan');
        const friend4 = screen.getByLabelText('Ashley');
        fireEvent.click(friend1)
        fireEvent.click(friend2)
        fireEvent.click(friend3)
        fireEvent.click(friend4)
      
        expect(friend1).toBeChecked();
        expect(friend2).toBeChecked();
        expect(friend3).toBeChecked();
        expect(friend4).toBeChecked();
        expect(onSelectionChange).toHaveBeenLastCalledWith(['1', '2', '3', '4']);

        
    });
    it('deselect all friends', ()=>{
        const onSelectionChange = vi.fn();
        render(<FriendsChecklist
                    friends={friends}
                    onSelectionChange={onSelectionChange}
                    />
        );
        const friend1 = screen.getByLabelText('Emma');
        const friend2 = screen.getByLabelText('Jenny');
        const friend3 = screen.getByLabelText('Ryan');
        const friend4 = screen.getByLabelText('Ashley');
        fireEvent.click(friend1)
        fireEvent.click(friend1)

        fireEvent.click(friend2)
        fireEvent.click(friend2)

        fireEvent.click(friend3)
        fireEvent.click(friend3)

        fireEvent.click(friend4)
        fireEvent.click(friend4)
      
        expect(friend1).not.toBeChecked();
        expect(friend2).not.toBeChecked();
        expect(friend3).not.toBeChecked();
        expect(friend4).not.toBeChecked();
        expect(onSelectionChange).toHaveBeenLastCalledWith([]);

        
    });
    it('dashboard receives right list each time a change is made', ()=>{
        const onSelectionChange = vi.fn();
        render(<FriendsChecklist
                    friends={friends}
                    onSelectionChange={onSelectionChange}
                    />
        );
        const friend1 = screen.getByLabelText('Emma');
        const friend2 = screen.getByLabelText('Jenny');
        
        fireEvent.click(friend1)
        expect(onSelectionChange).toHaveBeenLastCalledWith(['1']);
        fireEvent.click(friend2)
        expect(onSelectionChange).toHaveBeenLastCalledWith(['1', '2']);

        fireEvent.click(friend2)
        expect(onSelectionChange).toHaveBeenLastCalledWith(['1']);
        fireEvent.click(friend1)
        expect(onSelectionChange).toHaveBeenLastCalledWith([]);

        
    });
    
})
